import { FetchRequest, JsonRpcProvider, toQuantity } from "ethers";

export function requireChain(actual, expected) {
  if (Number(actual) !== expected)
    throw new Error(
      "Network mismatch. Expected chain " +
        expected +
        ", received " +
        Number(actual) +
        ".",
    );
}

export function connectEndpoints(rpcUrls, chainId, timeoutMs) {
  return rpcUrls.map((url, i) => {
    const request = new FetchRequest(url);
    request.timeout = timeoutMs;
    const provider = new JsonRpcProvider(request, chainId, {
      staticNetwork: true,
      batchMaxCount: 1,
      cacheTimeout: -1,
    });
    return {
      url,
      label: ["Primary", "Secondary"][i] ?? "RPC " + (i + 1),
      provider,
    };
  });
}

export async function checkEndpoint(endpoint, chainId) {
  requireChain(await endpoint.provider.send("eth_chainId", []), chainId);
  return endpoint.provider;
}

export async function finalizedSnapshot(endpoints, chainId, minBlock, read) {
  if (
    endpoints.length < 2 ||
    new Set(endpoints.map((e) => new URL(e.url).href)).size !== endpoints.length
  )
    throw new Error("Configure two distinct RPC endpoints for comparison.");
  const sources = await Promise.all(
    endpoints.map((e) => checkEndpoint(e, chainId)),
  );
  const finalized = await Promise.all(
    sources.map((p) => p.send("eth_getBlockByNumber", ["finalized", false])),
  );
  if (finalized.some((b) => !b?.hash || !/^0x[0-9a-f]+$/i.test(b.number)))
    throw new Error("A source did not return a finalized block.");
  const blockNumber = Math.min(...finalized.map((b) => Number(b.number)));
  if (blockNumber < minBlock)
    throw new Error("The operation has not reached a common finalized block.");
  const states = await Promise.all(
    sources.map(async (provider, index) => {
      const tag = toQuantity(blockNumber);
      const block = await provider.send("eth_getBlockByNumber", [tag, false]);
      if (
        !/^0x[0-9a-f]{64}$/i.test(block?.hash) ||
        Number(block.number) !== blockNumber
      )
        throw new Error("A source returned an invalid common block.");
      const head = finalized[index];
      if (Number(head.number) === blockNumber && head.hash !== block.hash)
        throw new Error("The common block differs from the reported finalized hash.");
      const value = await read(provider, blockNumber);
      const after = await provider.send("eth_getBlockByNumber", [tag, false]);
      if (after?.hash !== block.hash)
        throw new Error("The common block changed during verification.");
      return { value, blockHash: block.hash };
    }),
  );
  if (states.some((s) => JSON.stringify(s) !== JSON.stringify(states[0])))
    throw new Error("RPC sources disagree at the common finalized block.");
  return {
    ...states[0],
    blockNumber,
    sources: endpoints.map((e) => e.label),
  };
}
