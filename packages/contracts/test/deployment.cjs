const assert = require("node:assert/strict");
const { mkdtemp, readFile, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const hre = require("hardhat");

describe("Deployment and demonstration", function () {
  it("ships a browser ABI matching every compiled entry", async () => {
    const { abi } = await hre.artifacts.readArtifact("ComputePass");
    assert.deepEqual(require("../abi/ComputePass.json"), abi);
  });

  it("rejects configured local accounts as public deployment signers", async () => {
    const { publicSigner } = require("../scripts/deployment.cjs");
    const { HARDHAT_NETWORK_MNEMONIC } = require("hardhat/internal/core/config/default-config");
    const dev = hre.ethers.HDNodeWallet.fromPhrase(HARDHAT_NETWORK_MNEMONIC, "", "m/44'/60'/0'/0/3");
    await assert.rejects(publicSigner(hre.ethers.provider, dev.privateKey), /development account/i);
    await assert.rejects(publicSigner(hre.ethers.provider, ""), /SEPOLIA_DEPLOYER_KEY/);
  });

  it("validates the target chain before performing any write", async () => {
    const { checkNetwork } = require("../scripts/deployment.cjs");
    await assert.rejects(checkNetwork(hre.ethers.provider, 11155111), /expected 11155111/i);
    await assert.rejects(checkNetwork(hre.ethers.provider, 1), /unsupported/i);
    await checkNetwork(hre.ethers.provider, 31337);
  });

  it("writes a verifiable manifest and reuses the same local registry on restart", async () => {
    const { deploy } = require("../scripts/deployment.cjs");
    const path = join(await mkdtemp(join(tmpdir(), "computepass-")), "deployment.json");
    const manifest = await deploy(hre, 31337, path);
    assert.deepEqual(JSON.parse(await readFile(path, "utf8")), manifest);
    const receipt = await hre.ethers.provider.getTransactionReceipt(manifest.transactionHash);
    assert.equal(receipt.contractAddress, manifest.address);
    assert.equal(receipt.blockNumber, manifest.deploymentBlock);
    assert.equal(manifest.chainId, 31337);
    assert.equal(manifest.issuer, (await hre.ethers.getSigners())[0].address);
    assert.deepEqual(await deploy(hre, 31337, path), manifest);
    await writeFile(path, JSON.stringify({ ...manifest, chainId: 11155111 }));
    await assert.rejects(deploy(hre, 31337, path), /different network/i);
  });

  it("seeds genuine local data once, leaving subsequent user transfers intact", async () => {
    const { seed } = require("../scripts/demo.cjs");
    const registry = await hre.ethers.deployContract("ComputePass");
    const [, alice, bob, charlie] = await hre.ethers.getSigners();
    await seed(hre, registry);
    assert.equal(await registry.assetCount(), 6n);
    const ids = await Promise.all(Array.from({ length: 6 }, (_, index) => registry.assetIdAt(index)));
    const assets = await Promise.all(ids.map((id) => registry.getAsset(id)));
    assert.equal(assets.filter((a) => a.owner === alice.address).length, 3);
    assert.equal(assets.filter((a) => a.owner === bob.address).length, 2);
    assert.equal(assets.filter((a) => a.owner === charlie.address).length, 1);
    assert.equal(assets.filter((a) => a.status === 1n).length, 1);
    const sample = assets.find((a) => a.owner === alice.address && a.status === 0n);
    await registry.connect(alice).transfer(sample.id, charlie.address, sample.version);
    await seed(hre, registry);
    assert.equal(await registry.assetCount(), 6n);
    assert.equal((await registry.getAsset(sample.id)).owner, charlie.address);
  });
});
