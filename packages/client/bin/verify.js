import { context, run, print, sleep } from "./context.js";
run(async () => {
  const [uuid, mode = "secondary", min = "0"] = process.argv.slice(2);
  if (!uuid || !["primary", "secondary", "compare", "wait"].includes(mode))
    throw new Error(
      "Usage: verify UUID [primary|secondary|compare|wait] [minimum block]",
    );
  const minBlock = Number(min);
  if (!Number.isSafeInteger(minBlock) || minBlock < 0)
    throw new Error("Enter a nonnegative block number.");
  const client = await context();
  if (mode === "compare" || mode === "wait") {
    const deadline = Date.now() + 25 * 60000;
    while (true) {
      try {
        print({
          chainId: client.chainId,
          registry: client.address,
          ...(await client.verify(uuid, minBlock)),
        });
        return;
      } catch (error) {
        if (
          mode !== "wait" ||
          !error.message.includes("has not reached") ||
          Date.now() >= deadline
        )
          throw error;
        await sleep(12000);
      }
    }
  }
  const endpoint = client.endpoints[mode === "primary" ? 0 : 1];
  const provider = await client.check(endpoint);
  const block = await provider.getBlock("latest");
  const c = client.contract(provider);
  const { encodeUuid } = await import("../src/index.js");
  const state = await c.getAsset(encodeUuid(uuid), { blockTag: block.number });
  print({
    source: endpoint.label,
    chainId: client.chainId,
    registry: client.address,
    uuid,
    owner: state.owner,
    status: Number(state.status) === 0 ? "ACTIVE" : "REDEEMED",
    version: Number(state.version),
    blockNumber: block.number,
    blockHash: block.hash,
  });
});
