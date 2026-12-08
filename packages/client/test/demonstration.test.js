import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Transaction, Wallet, getAddress } from "ethers";
import * as api from "../src/index.js";

const address = "0x0000000000000000000000000000000000000001";
const uuid = "175a7cd3-b439-4c48-811e-c939326a9916";
const owner = "0x00000000000000000000000000000000000000aa";
const config = { chainId: 31337, address, deploymentBlock: 0 };

async function rpc(t, responses) {
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const { id, method, params } = JSON.parse(body);
    calls.push({ method, params });
    let result = responses[method];
    if (typeof result === "function") result = result(params);
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify(
        result && result.rpcError
          ? { jsonrpc: "2.0", id, error: result.rpcError }
          : { jsonrpc: "2.0", id, result: result ?? null },
      ),
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  return { url: "http://127.0.0.1:" + server.address().port, calls };
}
function encodedAsset(version = 2, status = 0) {
  return api.registryInterface.encodeFunctionResult("getAsset", [
    [
      api.encodeUuid(uuid),
      owner,
      status,
      version,
      1700000000,
      ["Demo", "NVIDIA A100", 1, 240, "Pool", ""],
    ],
  ]);
}
const block = { number: "0x10", hash: "0x" + "22".repeat(32) };
const chain = {
  eth_chainId: "0x7a69",
  eth_blockNumber: "0x10",
  eth_getBlockByNumber: () => ({
    ...block,
    baseFeePerGas: "0x1",
    timestamp: "0x1",
    parentHash: "0x" + "00".repeat(32),
    transactions: [],
    difficulty: "0x0",
    gasLimit: "0x1c9c380",
    gasUsed: "0x0",
    miner: "0x" + "00".repeat(20),
    extraData: "0x",
    nonce: "0x0000000000000000",
  }),
  eth_getTransactionCount: "0x0",
  eth_maxPriorityFeePerGas: "0x1",
  eth_gasPrice: "0x2",
};

test("signed-envelope helpers are importable by the browser bundle", () => {
  for (const name of [
    "prepareTransfers",
    "inspectEnvelope",
    "submitExact",
    "negativeCall",
  ])
    assert.equal(typeof api[name], "function", name);
});

test("a simulated primary outage moves reads to the secondary and can be restored", async (t) => {
  const primary = await rpc(t, { ...chain, eth_getBalance: "0x1" });
  const secondary = await rpc(t, { ...chain, eth_getBalance: "0x2" });
  const client = new api.RegistryClient({
    ...config,
    rpcUrls: [primary.url, secondary.url],
    timeoutMs: 500,
  });
  client.setOutage(0, true);
  assert.equal(client.outage(0), true);
  assert.deepEqual(
    (await client.health()).map((h) => h.healthy),
    [false, true],
  );
  assert.equal(await client.balance(address), "0.000000000000000002");
  client.setOutage(0, false);
  assert.equal(await client.balance(address), "0.000000000000000001");
});

test("an independent read uses only the selected source and reports its block", async (t) => {
  const primary = await rpc(t, { ...chain, eth_call: encodedAsset(2) });
  const secondary = await rpc(t, { ...chain, eth_call: encodedAsset(2) });
  const client = new api.RegistryClient({
    ...config,
    rpcUrls: [primary.url, secondary.url],
  });
  const read = await client.readFrom(1, uuid);
  assert.equal(read.source, "Secondary");
  assert.equal(read.asset.owner, getAddress(owner));
  assert.equal(read.asset.version, 2);
  assert.equal(read.blockNumber, 16);
  assert.equal(read.blockHash, block.hash);
  assert.equal(primary.calls.filter((c) => c.method === "eth_call").length, 0);
});

test("an unauthorized attempt is refused by the contract, recorded on chain and leaves the state unchanged", async (t) => {
  const reverted = api.registryInterface.encodeErrorResult("OwnerOnly", []);
  let sent;
  const node = await rpc(t, {
    ...chain,
    eth_call: ([call]) =>
      call.data.startsWith(api.registryInterface.getFunction("getAsset").selector)
        ? encodedAsset(2)
        : { rpcError: { code: 3, message: "execution reverted", data: reverted } },
    eth_sendRawTransaction: ([raw]) => (sent = Transaction.from(raw)).hash,
    eth_getTransactionReceipt: () => ({
      transactionHash: sent.hash,
      blockHash: block.hash,
      blockNumber: "0x11",
      status: "0x0",
      logs: [],
      gasUsed: "0x5208",
      cumulativeGasUsed: "0x5208",
      effectiveGasPrice: "0x1",
      transactionIndex: "0x0",
      from: sent.from,
      to: sent.to,
      contractAddress: null,
      logsBloom: "0x" + "00".repeat(256),
      type: "0x2",
    }),
  });
  const client = new api.RegistryClient({
    ...config,
    rpcUrls: [node.url, node.url],
  });
  const charlie = Wallet.createRandom();
  const result = await client.attempt(charlie, "transfer", uuid, charlie.address);
  assert.equal(result.status, "REJECTED");
  assert.equal(result.reason, "OwnerOnly");
  assert.equal(result.signer, charlie.address);
  assert.equal(result.hash, sent.hash);
  assert.equal(result.blockNumber, 17);
  assert.equal(result.before.owner, result.after.owner);
  assert.equal(result.after.version, 2);
});

test("an attempt that the contract would accept is not sent as a negative demonstration", async (t) => {
  const node = await rpc(t, { ...chain, eth_call: encodedAsset(2) });
  const client = new api.RegistryClient({
    ...config,
    rpcUrls: [node.url, node.url],
  });
  await assert.rejects(
    client.attempt(Wallet.createRandom(), "redeem", uuid),
    /would succeed|authorized/i,
  );
  assert.equal(
    node.calls.filter((c) => c.method === "eth_sendRawTransaction").length,
    0,
  );
});

test("local test funding is limited to the loopback development chain", async () => {
  const client = new api.RegistryClient({
    ...config,
    chainId: 11155111,
    rpcUrls: ["https://example.test", "https://example2.test"],
  });
  await assert.rejects(client.fundLocal(address), /local/i);
});
