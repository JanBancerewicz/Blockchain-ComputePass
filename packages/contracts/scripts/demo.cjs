const { checkNetwork } = require("./deployment.cjs");

// Fixed UUIDs let a restart resume incomplete seed transactions without duplicates.
const examples = [
  ["Foundation model training", "NVIDIA H100", 4, 360, "Atlas", 1],
  ["Vision benchmark", "NVIDIA A100", 2, 240, "Meridian", 1],
  ["Inference profiling", "NVIDIA L40S", 1, 120, "Vector", 1, "redeem"],
  ["Embedding evaluation", "NVIDIA A100", 1, 180, "Meridian", 1, "transfer"],
  ["Multilingual fine-tuning", "NVIDIA H100", 2, 300, "Atlas", 2],
  ["Image synthesis study", "NVIDIA L40S", 2, 90, "Vector", 3],
];

async function seed(hre, registry) {
  await checkNetwork(hre.ethers.provider, 31337);
  const wallets = await hre.ethers.getSigners();
  if ((await registry.issuer()) !== wallets[0].address) throw new Error("Unexpected local issuer.");
  for (const [index, [name, gpuModel, gpuCount, durationMinutes, cluster, ownerIndex, action]] of examples.entries()) {
    const id = "0x958af7246fc74441821c" + String(index + 1).padStart(12, "0");
    const wallet = wallets[ownerIndex];
    if (!await registry.exists(id)) {
      const metadata = { name, gpuModel, gpuCount, durationMinutes, cluster, description: "Local demonstration allocation." };
      await (await registry.issue(id, wallet.address, metadata)).wait();
    }
    if (!action) continue;
    const asset = await registry.getAsset(id);
    if (asset.version !== 1n || asset.owner !== wallet.address || asset.metadata.name !== name) continue;
    if (action === "redeem") {
      await (await registry.connect(wallet).redeem(id, 1)).wait();
    } else {
      await (await registry.connect(wallet).transfer(id, wallets[2].address, 1)).wait();
    }
  }
}

module.exports = { seed };
