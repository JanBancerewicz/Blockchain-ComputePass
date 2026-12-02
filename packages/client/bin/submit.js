import { readFile } from "node:fs/promises";
import { context, inputPath, print, run } from "./context.js";
import { inspectEnvelope, submitExact } from "./envelope.js";
run(async () => {
  const [file, mode = "primary"] = process.argv.slice(2);
  if (!file || !["primary", "secondary", "conflict", "unsigned"].includes(mode))
    throw new Error(
      "Usage: submit ENVELOPE [primary|secondary|conflict|unsigned]",
    );
  const client = await context();
  const envelope = JSON.parse(await readFile(inputPath(file), "utf8"));
  const txs = inspectEnvelope(envelope, client);
  if ((mode === "conflict") !== (txs.length === 2))
    throw new Error("Use conflict mode for a signed pair.");
  const indices = mode === "conflict" ? [0, 1] : [mode === "secondary" ? 1 : 0];
  const providers = await Promise.all(
    indices.map((i) => client.check(client.endpoints[i])),
  );
  if (mode === "unsigned") {
    try {
      await providers[0].send("eth_sendRawTransaction", [
        txs[0].unsignedSerialized,
      ]);
    } catch (error) {
      const reason = error.error?.message ?? error.info?.error?.message ?? "";
      if (
        !/input too short|signature|unsigned|rlp|invalid transaction|decode|fields|transaction type|signed/i.test(
          reason,
        )
      )
        throw error;
      print({
        status: "REJECTED",
        reason,
        uuid: envelope.uuid,
        asset: await client.asset(envelope.uuid),
      });
      return;
    }
    throw new Error("Unexpected acceptance of an unsigned transaction.");
  }
  const submissions = await Promise.all(
    txs.map((tx, i) => submitExact(providers[i], tx)),
  );
  print({
    chainId: client.chainId,
    registry: client.address,
    uuid: envelope.uuid,
    version: envelope.version,
    nonce: txs[0].nonce,
    submissions,
  });
  // Accepted competing hashes can be replaced. Poll both until either is included.
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    const receipts = await Promise.all(
      txs.map((tx) => client.read((p) => p.getTransactionReceipt(tx.hash))),
    );
    const included = receipts.filter(Boolean);
    if (included.length) {
      if (included.length !== 1 || included[0].status !== 1)
        throw new Error("Expected exactly one successful transfer.");
      const receipt = included[0],
        history = await client.history(envelope.uuid);
      const events = history.filter(
        (e) =>
          txs.some((tx) => tx.hash === e.hash) && e.operation === "TRANSFER",
      );
      if (events.length !== 1)
        throw new Error(
          "Expected one transfer event matching the authorization.",
        );
      print({
        status: "SUCCESS",
        canonicalTransaction: receipt.hash,
        blockNumber: receipt.blockNumber,
        blockHash: receipt.blockHash,
        transferCount: events.length,
        asset: await client.asset(envelope.uuid),
      });
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error(
    "Inclusion has not been observed. Check the recorded hashes before any further action.",
  );
});
