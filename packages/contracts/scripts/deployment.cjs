const { randomUUID } = require("node:crypto");
const { mkdir, readFile, rename, writeFile } = require("node:fs/promises");
const { dirname, resolve } = require("node:path");
const { HDNodeWallet, Wallet } = require("ethers");
const { defaultHardhatNetworkHdAccountsConfigParams: localAccounts } = require("hardhat/internal/core/config/default-config");

function manifestPath() {
  return resolve(__dirname, "../../..", process.env.DEPLOYMENT_FILE || "apps/web/public/deployment.json");
}

async function checkNetwork(provider, expected) {
  if (![31337, 11155111].includes(expected)) throw new Error("Unsupported deployment network.");
  const chainId = Number(await provider.send("eth_chainId", []));
  if (chainId !== expected) throw new Error(`Received chain ${chainId}; expected ${expected}.`);
  if (expected === 31337) {
    const metadata = await provider.send("hardhat_metadata", []);
    if (Number(metadata.chainId) !== 31337) throw new Error("A local Hardhat network is required.");
  }
}

async function publicSigner(provider, key) {
  if (!key || !/^(?:0x)?[0-9a-f]{64}$/i.test(key)) throw new Error("Set a valid SEPOLIA_DEPLOYER_KEY.");
  let wallet;
  try {
    wallet = new Wallet(key, provider);
  } catch {
    throw new Error("Set a valid SEPOLIA_DEPLOYER_KEY.");
  }
  const parent = HDNodeWallet.fromPhrase(localAccounts.mnemonic, "", "m/44'/60'/0'/0");
  for (let index = 0; index < localAccounts.count; index++) {
    if (parent.deriveChild(index).address === wallet.address) {
      throw new Error("A Hardhat development account cannot deploy to Sepolia.");
    }
  }
  return wallet;
}

async function readManifest(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function deploy(hre, chainId, file) {
  const { ethers } = hre;
  await checkNetwork(ethers.provider, chainId);
  const existing = await readManifest(file);
  if (existing) {
    if (existing.chainId !== chainId) throw new Error("Manifest belongs to a different network. Select another DEPLOYMENT_FILE.");
    const receipt = await ethers.provider.getTransactionReceipt(existing.transactionHash);
    if (receipt?.status === 1 && receipt.contractAddress === existing.address &&
        receipt.blockNumber === existing.deploymentBlock && await ethers.provider.getCode(existing.address) !== "0x") {
      const registry = await ethers.getContractAt("ComputePass", existing.address, ethers.provider);
      if (await registry.issuer() === existing.issuer) return existing;
    }
    if (chainId !== 31337) throw new Error("Cannot verify recorded deployment. Check the network and manifest.");
  }

  const signer = chainId === 31337 ? (await ethers.getSigners())[0] :
    await publicSigner(ethers.provider, process.env.SEPOLIA_DEPLOYER_KEY);
  await checkNetwork(ethers.provider, chainId);
  const registry = await ethers.deployContract("ComputePass", signer);
  const receipt = await registry.deploymentTransaction().wait();
  if (receipt?.status !== 1) throw new Error("Contract deployment did not succeed.");
  const manifest = {
    chainId, address: await registry.getAddress(), deploymentBlock: receipt.blockNumber,
    transactionHash: receipt.hash, issuer: await registry.issuer(),
  };
  await mkdir(dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(manifest, null, 2) + "\n");
  await rename(temporary, file);
  return manifest;
}

module.exports = { manifestPath, publicSigner, checkNetwork, readManifest, deploy };
