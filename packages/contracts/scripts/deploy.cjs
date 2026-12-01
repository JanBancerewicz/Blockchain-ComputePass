const hre = require("hardhat");
const { deploy, manifestPath } = require("./deployment.cjs");

async function main() {
  const { name } = hre.network;
  if (!["localhost", "sepolia"].includes(name)) throw new Error("Choose localhost or sepolia explicitly.");
  if (name === "sepolia" && !process.env.SEPOLIA_RPC_URL) throw new Error("Set SEPOLIA_RPC_URL.");
  const result = await deploy(hre, name === "localhost" ? 31337 : 11155111, manifestPath());
  console.log(`ComputePass on chain ${result.chainId}: ${result.address} (block ${result.deploymentBlock}).`);
}

main().catch((error) => { console.error(error.shortMessage || error.message); process.exitCode = 1; });
