import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { Wallet, parseEther } from "ethers";
import { RegistryClient, registryInterface } from "../src/index.js";
import { context, print } from "./context.js";
import { inspectEnvelope, prepareTransfers, submitExact } from "./envelope.js";

const verifyScript = fileURLToPath(new URL("./verify.js", import.meta.url));
const runFile = promisify(execFile);
const client = await context();
assert.equal(
  client.chainId,
  31337,
  "This runner funds ephemeral wallets on local Hardhat only.",
);
const issuer = await client.localWallet(0);
const [primary, secondary] = await Promise.all(
  client.endpoints.map((e) => client.check(e)),
);
assert.equal(
  Number((await primary.send("hardhat_metadata", [])).chainId),
  31337,
);
const [alice, bob, charlie] = Array.from({ length: 3 }, () =>
  Wallet.createRandom().connect(primary),
);
for (const owner of [alice, bob, charlie]) {
  await (
    await issuer.sendTransaction({
      to: owner.address,
      value: parseEther("0.2"),
      chainId: 31337,
    })
  ).wait();
}
const metadata = {
  name: "Acceptance allocation",
  cluster: "Test cluster",
  gpuModel: "NVIDIA A100",
  gpuCount: 1,
  durationMinutes: 240,
};
const [a1, a2, a3, a4, a5] = Array.from({ length: 5 }, () => randomUUID());
function evidence(test, details) {
  print({ test, result: "LOCAL PASS", ...details });
}
async function receipt(transaction) {
  const r = await (await transaction).wait();
  assert.equal(r.status, 1);
  return { hash: r.hash, blockNumber: r.blockNumber, blockHash: r.blockHash };
}
async function state(uuid, owner, status, version) {
  const asset = await client.asset(uuid);
  assert.deepEqual(
    [asset.uuid, asset.owner, asset.status, asset.version],
    [uuid, owner.address, status, version],
  );
  return { uuid, owner: asset.owner, status, version };
}
const issue = (id) =>
  receipt(client.issue(issuer, id, alice.address, metadata));
const transfer = (id, from, to, version) =>
  receipt(client.transfer(from, id, to.address, version));
const redeem = (id, from, version) => receipt(client.redeem(from, id, version));
async function rejected(action, name) {
  await assert.rejects(action, (error) => {
    const data =
      error.data ?? error.info?.error?.data?.data ?? error.info?.error?.data;
    return (
      typeof data === "string" &&
      registryInterface.parseError(data)?.name === name
    );
  });
}
async function sign(uuid, from, recipients, version = 1, provider = primary) {
  const envelope = await prepareTransfers({
    signer: from,
    provider,
    chainId: 31337,
    address: client.address,
    uuid,
    version,
    recipients: recipients.map((a) => a.address),
  });
  return inspectEnvelope(envelope, client);
}
async function independent(uuid, mode = "secondary", minBlock = 0) {
  const { stdout } = await runFile(
    process.execPath,
    [verifyScript, uuid, mode, String(minBlock)],
    { env: process.env },
  );
  return JSON.parse(stdout);
}
const first = await issue(a1);
evidence("T1", { ...first, ...(await state(a1, alice, "ACTIVE", 1)) });
evidence("T2", await state(a1, alice, "ACTIVE", 1));
evidence("T3", {
  ...(await transfer(a1, alice, bob, 1)),
  ...(await state(a1, bob, "ACTIVE", 2)),
});
await rejected(client.transfer(charlie, a1, charlie.address, 2), "OwnerOnly");
evidence("T4", {
  rejection: "OwnerOnly",
  ...(await state(a1, bob, "ACTIVE", 2)),
});
evidence("T5", {
  ...(await redeem(a1, bob, 2)),
  ...(await state(a1, bob, "REDEEMED", 3)),
});
await rejected(client.redeem(bob, a1, 3), "AlreadyRedeemed");
await state(a1, bob, "REDEEMED", 3);
await rejected(client.transfer(bob, a1, charlie.address, 3), "AlreadyRedeemed");
evidence("T6", {
  rejections: ["AlreadyRedeemed", "AlreadyRedeemed"],
  ...(await state(a1, bob, "REDEEMED", 3)),
});
await issue(a2);
const [authorized] = await sign(a2, alice, [bob]);
await assert.rejects(
  primary.send("eth_sendRawTransaction", [authorized.unsignedSerialized]),
  (error) => {
    const reason = error.error?.message ?? error.info?.error?.message ?? "";
    return /input too short|signature|unsigned|rlp|invalid transaction|decode|fields|transaction type|signed/i.test(
      reason,
    );
  },
);
await state(a2, alice, "ACTIVE", 1);
// A second wallet signs its own transaction. Including gas skips preflight and exercises execution directly.
const wrongCall = await client
  .contract(charlie)
  .transfer.populateTransaction(
    registryInterface.parseTransaction(authorized).args.id,
    bob.address,
    1,
  );
const wrongRaw = await charlie.signTransaction(
  await charlie.populateTransaction({
    ...wrongCall,
    gasLimit: 120000,
    chainId: 31337,
  }),
);
await assert.rejects(
  primary.send("eth_sendRawTransaction", [wrongRaw]),
  (error) => {
    const reason = JSON.stringify(error.error ?? error.info?.error ?? {});
    return (
      reason.includes("OwnerOnly") ||
      reason.includes(registryInterface.getError("OwnerOnly").selector)
    );
  },
);
await state(a2, alice, "ACTIVE", 1);
await submitExact(primary, authorized);
const authorizedReceipt = await primary.getTransactionReceipt(authorized.hash);
assert.equal(authorizedReceipt.status, 1);
evidence("T7", {
  unsigned: "REJECTED",
  wrongSigner: "REJECTED",
  signer: authorized.from,
  nonce: authorized.nonce,
  hash: authorized.hash,
  blockNumber: authorizedReceipt.blockNumber,
  ...(await state(a2, bob, "ACTIVE", 2)),
});
const replay = await submitExact(secondary, authorized);
const replayReceipt = await secondary.getTransactionReceipt(authorized.hash);
assert.equal(replayReceipt.blockHash, authorizedReceipt.blockHash);
const a2History = await client.history(a2);
assert.deepEqual(
  a2History.map((e) => e.operation),
  ["ISSUE", "TRANSFER"],
);
evidence("T8", {
  duplicate: replay,
  nonce: authorized.nonce,
  canonicalBlock: replayReceipt.blockHash,
  successfulTransfers: 1,
  ...(await state(a2, bob, "ACTIVE", 2)),
});
await issue(a3);
await transfer(a3, alice, bob, 1);
await transfer(a3, bob, charlie, 2);
await redeem(a3, charlie, 3);
const history = await client.history(a3);
assert.deepEqual(
  history.map((e) => [e.operation, e.from, e.to]),
  [
    ["ISSUE", await issuer.getAddress(), alice.address],
    ["TRANSFER", alice.address, bob.address],
    ["TRANSFER", bob.address, charlie.address],
    ["REDEEM", charlie.address, charlie.address],
  ],
);
assert.ok(
  history.every((e) => e.uuid === a3 && e.logIndex >= 0 && e.timestamp > 0),
);
assert.equal(new Set(history.map((e) => e.hash + "-" + e.logIndex)).size, 4);
evidence("T9", { history, ...(await state(a3, charlie, "REDEEMED", 4)) });
const independentState = await independent(a3);
assert.equal(independentState.owner, charlie.address);
assert.equal(independentState.status, "REDEEMED");
evidence("T10", independentState);
await issue(a4);
const tx4 = await transfer(a4, alice, bob, 1);
const compared = await independent(a4, "compare", tx4.blockNumber);
assert.equal(compared.asset.owner, bob.address);
assert.equal(compared.asset.status, "ACTIVE");
evidence("T11", {
  scope: "two local transports / one Hardhat node",
  ...compared,
});
const offlineClient = new RegistryClient({
  chainId: 31337,
  address: client.address,
  deploymentBlock: client.deploymentBlock,
  rpcUrls: ["http://127.0.0.1:1", client.endpoints[1].url],
  timeoutMs: 1000,
});
const outage = await offlineClient.health();
assert.deepEqual(
  outage.map((e) => e.healthy),
  [false, true],
);
const survivingProvider = await offlineClient.read((p) => p);
const continued = await receipt(
  offlineClient.transfer(
    bob.connect(survivingProvider),
    a4,
    charlie.address,
    2,
  ),
);
const restored = await independent(a4, "primary");
assert.equal(restored.owner, charlie.address);
assert.equal(restored.status, "ACTIVE");
evidence("T12", { outage, continued, restored });
await issue(a5);
const candidates = await sign(a5, alice, [bob, charlie]);
const competing = await Promise.all(
  candidates.map((tx, i) => submitExact([primary, secondary][i], tx)),
);
const receipts = await Promise.all(
  candidates.map((tx) => primary.getTransactionReceipt(tx.hash)),
);
const successes = receipts.filter((r) => r?.status === 1);
assert.equal(successes.length, 1);
const events = await client.history(a5);
assert.deepEqual(
  events.map((e) => e.operation),
  ["ISSUE", "TRANSFER"],
);
assert.equal(events[1].hash, successes[0].hash);
const winner = events[1].to;
assert.ok([bob.address, charlie.address].includes(winner));
await state(a5, { address: winner }, "ACTIVE", 2);
evidence("T13", {
  uuid: a5,
  nonce: candidates[0].nonce,
  expectedVersion: 1,
  competing,
  winner,
  included: successes[0].hash,
  blockNumber: successes[0].blockNumber,
});
const convergence = await independent(a5, "compare", successes[0].blockNumber);
assert.equal(convergence.asset.owner, winner);
assert.equal(convergence.asset.version, 2);
evidence("T14", {
  scope: "Hardhat finalized tag / one node; public finality requires Sepolia",
  ...convergence,
});
