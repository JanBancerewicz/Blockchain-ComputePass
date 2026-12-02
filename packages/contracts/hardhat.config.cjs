require("@nomicfoundation/hardhat-ethers");
const { resolve } = require("node:path");
const { existsSync } = require("node:fs");
const envFile = resolve(__dirname, "../../.env");
if (existsSync(envFile)) process.loadEnvFile(envFile);
const { subtask } = require("hardhat/config");
const { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } = require("hardhat/builtin-tasks/task-names");

subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD).setAction(async ({ solcVersion }, _, next) => {
  if (solcVersion !== "0.8.28") return next();
  return {
    compilerPath: require.resolve("solc/soljson.js"),
    isSolcJs: true,
    version: solcVersion,
    longVersion: require("solc").version(),
  };
});

module.exports = {
  solidity: { version: "0.8.28", settings: { optimizer: { enabled: true, runs: 200 } } },
  networks: {
    localhost: { chainId: 31337, gas: "auto", url: process.env.LOCAL_RPC_URL || "http://127.0.0.1:8545" },
    sepolia: { chainId: 11155111, url: process.env.SEPOLIA_RPC_URL || "http://127.0.0.1:0", accounts: [] },
  },
};
