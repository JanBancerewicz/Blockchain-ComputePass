import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import * as api from "../src/index.js";

const address = "0x0000000000000000000000000000000000000001";
const uuid = "175a7cd3-b439-4c48-811e-c939326a9916";
async function endpoint(t, responses) {
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const { id, method, params } = JSON.parse(body);
    calls.push({ method, params });
    const result = responses[method];
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        jsonrpc: "2.0",
        id,
        result: typeof result === "function" ? result(params) : result,
      }),
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  return { url: "http://127.0.0.1:" + server.address().port, calls };
}
const config = { chainId: 31337, address, deploymentBlock: 0 };
test("UUID codec preserves all 16 bytes and rejects malformed boundaries", () => {
  assert.equal(api.decodeUuid(api.encodeUuid(uuid)), uuid);
  assert.throws(() => api.encodeUuid(uuid.replace("-", "")));
});
test("unreachable primary fails over and reports each endpoint independently", async (t) => {
  const secondary = await endpoint(t, {
    eth_chainId: "0x7a69",
    eth_blockNumber: "0x12",
    eth_getBalance: "0xde0b6b3a7640000",
  });
  const client = new api.RegistryClient({
    ...config,
    rpcUrls: ["http://127.0.0.1:1", secondary.url],
    timeoutMs: 500,
  });
  assert.equal(await client.balance(address), "1.0");
  assert.deepEqual(
    (await client.health()).map((s) => s.healthy),
    [false, true],
  );
});
test("wrong chain never receives read or write operations", async (t) => {
  const other = await endpoint(t, { eth_chainId: "0x1" });
  const client = new api.RegistryClient({ ...config, rpcUrls: [other.url] });
  await assert.rejects(client.balance(address), /chain|network/i);
  assert.deepEqual(
    other.calls.map((c) => c.method),
    ["eth_chainId"],
  );
});
test("development identities require both a local chain and loopback RPCs", async () => {
  for (const [chainId, url] of [
    [11155111, "https://example.test"],
    [31337, "https://example.test"],
  ]) {
    const client = new api.RegistryClient({
      ...config,
      chainId,
      rpcUrls: [url],
    });
    await assert.rejects(client.localWallet(1), /local|loopback/i);
  }
});
test("wallet session refuses an injected account on a different network before authorization", async () => {
  const client = new api.RegistryClient({
    ...config,
    rpcUrls: ["http://localhost:8545"],
  });
  const calls = [];
  await assert.rejects(
    client.injectedWallet({
      request: async ({ method }) => {
        calls.push(method);
        return "0x1";
      },
    }),
    /chain|network/i,
  );
  assert.deepEqual(calls, ["eth_chainId"]);
});
test("injected wallet rejection is readable", () => {
  assert.match(api.errorMessage({ code: 4001 }), /rejected/i);
});
test("a standard local development address cannot authorize a Sepolia transfer", () => {
  assert.throws(
    () =>
      api.assertSigningAccount(
        11155111,
        "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
      ),
    /development account/,
  );
  assert.doesNotThrow(() =>
    api.assertSigningAccount(
      31337,
      "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    ),
  );
});
test("a connected but silent primary times out before a secondary read", async (t) => {
  const hanging = createServer(() => {});
  await new Promise((resolve) => hanging.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    hanging.closeAllConnections();
    return new Promise((resolve) => hanging.close(resolve));
  });
  const secondary = await endpoint(t, {
    eth_chainId: "0x7a69",
    eth_getBalance: "0x0",
  });
  const client = new api.RegistryClient({
    ...config,
    rpcUrls: ["http://127.0.0.1:" + hanging.address().port, secondary.url],
    timeoutMs: 100,
  });
  assert.equal(await client.balance(address), "0.0");
});
