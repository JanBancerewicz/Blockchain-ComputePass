const hre = require("hardhat");
const { seed } = require("./demo.cjs");
const { checkNetwork, manifestPath, readManifest } = require("./deployment.cjs");

async function main() {
  await checkNetwork(hre.ethers.provider, 31337);
  const manifest = await readManifest(manifestPath());
  if (manifest?.chainId !== 31337) throw new Error("Deploy a local registry before seeding.");
  const registry = await hre.ethers.getContractAt("ComputePass", manifest.address);
  await seed(hre, registry);
  console.log("Local demonstration allocations are ready.");
}

main().catch((error) => { console.error(error.shortMessage || error.message); process.exitCode = 1; });
