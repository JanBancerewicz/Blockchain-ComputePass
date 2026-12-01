const { writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { abi } = require("../artifacts/contracts/ComputePass.sol/ComputePass.json");

writeFileSync(resolve(__dirname, "../abi/ComputePass.json"), JSON.stringify(abi, null, 2) + "\n");
