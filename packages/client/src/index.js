import {
  BrowserProvider,
  Contract,
  Interface,
  Transaction,
  formatEther,
  getAddress,
  toQuantity,
} from "ethers";
import {
  checkEndpoint,
  connectEndpoints,
  finalizedSnapshot,
  requireChain,
} from "./network.js";
import abi from "../../contracts/abi/ComputePass.json" with { type: "json" };

import developmentAddresses from "./development-addresses.json" with { type: "json" };
import { negativeCall } from "./envelope.js";
export {
  prepareTransfers,
  inspectEnvelope,
  protocolRejection,
  submitExact,
  negativeCall,
} from "./envelope.js";

export function assertSigningAccount(chainId, address) {
  if (
    chainId === 11155111 &&
    developmentAddresses.includes(getAddress(address).toLowerCase())
  )
    throw new Error("A Hardhat development account cannot sign on Sepolia.");
}

// A signer whose private key is held in this process (keystore or generated wallet).
const holdsKey = (signer) => Boolean(signer?.signingKey);

export const registryInterface = new Interface(abi);
export const isLoopback = (host) =>
  ["127.0.0.1", "localhost", "[::1]"].includes(host);

export function encodeUuid(uuid) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(uuid))
    throw new Error("Enter a valid UUID.");
  return "0x" + uuid.replaceAll("-", "").toLowerCase();
}
export function decodeUuid(id) {
  if (!/^0x[\da-f]{32}$/i.test(id))
    throw new Error("Invalid bytes16 identifier.");
  const hex = id.slice(2).toLowerCase();
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
export function errorMessage(error) {
  if (
    [4001, "ACTION_REJECTED"].includes(error?.code) ||
    error?.info?.error?.code === 4001
  )
    return "The wallet request was rejected.";
  const data = error?.data ?? error?.info?.error?.data;
  if (typeof data === "string") {
    try {
      const decoded = registryInterface.parseError(data);
      if (decoded)
        return "Contract rejected the operation: " + decoded.name + ".";
    } catch {
      /* Node returned an unfamiliar error. */
    }
  }
  if (error?.code === "INSUFFICIENT_FUNDS")
    return "The signing account needs more test ETH for gas.";
  if (error?.code === "CALL_EXCEPTION")
    return "The contract rejected this operation.";
  if (error?.code === "NETWORK_ERROR" || error?.code === "TIMEOUT")
    return "The RPC connection is unavailable.";
  if (
    error instanceof Error &&
    !error.code &&
    !/https?:\/\/|0x[0-9a-f]{65}/i.test(error.message)
  )
    return error.message;
  return "The request could not be completed. Check the network and transaction history before retrying.";
}
function mapAsset(asset) {
  const { metadata } = asset;
  return {
    uuid: decodeUuid(asset.id),
    owner: getAddress(asset.owner),
    status: Number(asset.status) === 0 ? "ACTIVE" : "REDEEMED",
    version: Number(asset.version),
    createdAt: Number(asset.createdAt),
    name: metadata.name,
    gpuModel: metadata.gpuModel,
    gpuCount: Number(metadata.gpuCount),
    durationMinutes: Number(metadata.durationMinutes),
    cluster: metadata.cluster,
    description: metadata.description,
  };
}
export class RegistryClient {
  constructor({
    chainId,
    address,
    deploymentBlock,
    rpcUrls,
    timeoutMs = 5000,
  }) {
    if (![31337, 11155111].includes(chainId))
      throw new Error("Select local Hardhat or Sepolia.");
    if (!Number.isSafeInteger(deploymentBlock) || deploymentBlock < 0)
      throw new Error("Invalid deployment block.");
    if (!rpcUrls?.length || rpcUrls.some((url) => !/^https?:\/\//i.test(url)))
      throw new Error("Configure HTTP RPC endpoints.");
    this.chainId = chainId;
    this.address = getAddress(address);
    this.deploymentBlock = deploymentBlock;
    this.localAccounts = new WeakMap();
    this.endpoints = connectEndpoints(rpcUrls, chainId, timeoutMs);
    this.timeoutMs = timeoutMs;
    this.healthyProviders = this.endpoints.map((e) => e.provider);
    this.outages = this.endpoints.map(() => false);
  }
  // Demonstration of a transport outage: the endpoint is pointed at an unreachable loopback port.
  setOutage(index, down) {
    const endpoint = this.endpoints[index];
    if (!endpoint) throw new Error("Unknown RPC endpoint.");
    this.outages[index] = Boolean(down);
    endpoint.provider = down
      ? connectEndpoints(["http://127.0.0.1:1"], this.chainId, this.timeoutMs)[0]
          .provider
      : this.healthyProviders[index];
  }
  outage(index) {
    return Boolean(this.outages[index]);
  }
  isLocal() {
    return (
      this.chainId === 31337 &&
      this.endpoints.every((e) => isLoopback(new URL(e.url).hostname))
    );
  }
  async check(endpoint) {
    return checkEndpoint(endpoint, this.chainId);
  }
  async read(fn) {
    const errors = [];
    for (const endpoint of this.endpoints) {
      try {
        return await fn(await this.check(endpoint));
      } catch (error) {
        if (error.code === "CALL_EXCEPTION") throw error;
        errors.push(endpoint.label + ": " + errorMessage(error));
      }
    }
    throw new Error(errors.join(" / "));
  }
  contract(runner) {
    return new Contract(this.address, abi, runner);
  }
  issuer() {
    return this.read((provider) => this.contract(provider).issuer());
  }
  balance(address) {
    return this.read(async (provider) =>
      formatEther(await provider.getBalance(address)),
    );
  }
  asset(uuid) {
    const id = encodeUuid(uuid);
    return this.read(async (p) =>
      mapAsset(await this.contract(p).getAsset(id)),
    );
  }
  listAssets() {
    return this.read(async (provider) => {
      const c = this.contract(provider),
        blockTag = await provider.getBlockNumber();
      const count = Number(await c.assetCount({ blockTag }));
      const assets = [];
      for (let offset = 0; offset < count; offset += 16) {
        const batch = Array.from(
          { length: Math.min(count - offset, 16) },
          (_, i) => offset + i,
        );
        assets.push(
          ...(await Promise.all(
            batch.map(async (i) =>
              mapAsset(
                await c.getAsset(await c.assetIdAt(i, { blockTag }), {
                  blockTag,
                }),
              ),
            ),
          )),
        );
      }
      return assets;
    });
  }
  history(uuid) {
    const topics = [
      [
        ...["Issued", "Transferred", "Redeemed"].map(
          (name) => registryInterface.getEvent(name).topicHash,
        ),
      ],
    ];
    if (uuid)
      topics.push(
        registryInterface.encodeFilterTopics("Issued", [encodeUuid(uuid)])[1],
      );
    return this.read(async (provider) => {
      const tip = await provider.getBlockNumber(),
        logs = [];
      for (let from = this.deploymentBlock; from <= tip; from += 1000) {
        logs.push(
          ...(await provider.getLogs({
            address: this.address,
            topics,
            fromBlock: from,
            toBlock: Math.min(tip, from + 999),
          })),
        );
      }
      const blocks = new Map();
      return Promise.all(
        logs
          .sort((a, b) => a.blockNumber - b.blockNumber || a.index - b.index)
          .map(async (log) => {
            const { args, name } = registryInterface.parseLog(log);
            if (!blocks.has(log.blockHash))
              blocks.set(log.blockHash, provider.getBlock(log.blockHash));
            return {
              uuid: decodeUuid(args.id),
              operation: {
                Issued: "ISSUE",
                Transferred: "TRANSFER",
                Redeemed: "REDEEM",
              }[name],
              from: args.from ?? args.issuer ?? args.owner,
              to: args.to ?? args.owner,
              hash: log.transactionHash,
              logIndex: log.index,
              blockNumber: log.blockNumber,
              timestamp: (await blocks.get(log.blockHash)).timestamp,
              version: Number(args.version),
            };
          }),
      );
    });
  }
  health() {
    return Promise.all(
      this.endpoints.map(async (endpoint) => {
        try {
          const provider = await this.check(endpoint);
          return {
            label: endpoint.label,
            healthy: true,
            chainId: this.chainId,
            blockNumber: await provider.getBlockNumber(),
          };
        } catch (error) {
          return {
            label: endpoint.label,
            healthy: false,
            error: errorMessage(error),
          };
        }
      }),
    );
  }
  async verify(uuid, minBlock = 0) {
    const id = encodeUuid(uuid);
    const { value: asset, ...proof } = await finalizedSnapshot(
      this.endpoints,
      this.chainId,
      Math.max(minBlock, this.deploymentBlock),
      async (provider, blockTag) =>
        mapAsset(await this.contract(provider).getAsset(id, { blockTag })),
    );
    return { asset, ...proof };
  }
  // Reads one allocation from one named source only, independent of the console's cached state.
  async readFrom(index, uuid) {
    const endpoint = this.endpoints[index];
    if (!endpoint) throw new Error("Unknown RPC endpoint.");
    const provider = await this.check(endpoint);
    const head = await provider.send("eth_getBlockByNumber", ["latest", false]);
    const blockNumber = Number(head.number);
    const asset = mapAsset(
      await this.contract(provider).getAsset(encodeUuid(uuid), {
        blockTag: blockNumber,
      }),
    );
    return {
      source: endpoint.label,
      url: endpoint.url,
      chainId: this.chainId,
      registry: this.address,
      asset,
      blockNumber,
      blockHash: head.hash,
    };
  }
  // Submits an operation the contract must refuse, so the refusal is recorded on chain as a failed receipt.
  async attempt(signer, operation, uuid, recipient) {
    const before = await this.asset(uuid);
    const data = negativeCall(
      operation,
      uuid,
      before.version,
      recipient ?? before.owner,
    );
    const local = this.localAccounts.get(signer);
    const active =
      holdsKey(signer)
        ? signer.connect(await this.read(async (p) => p))
        : local
          ? await this.read((p) => p.getSigner(local))
          : signer;
    if (!active?.provider) throw new Error("Connect a wallet.");
    requireChain(await active.provider.send("eth_chainId", []), this.chainId);
    const from = await active.getAddress();
    assertSigningAccount(this.chainId, from);
    let reason;
    try {
      await active.provider.call({ to: this.address, data, from });
    } catch (error) {
      const raw = error?.data ?? error?.info?.error?.data;
      try {
        reason = registryInterface.parseError(raw)?.name;
      } catch {
        reason = undefined;
      }
      if (!reason) throw error;
    }
    if (!reason)
      throw new Error(
        "This wallet is authorized for the operation, so it would succeed. Use the normal action instead.",
      );
    const request = { to: this.address, data, gasLimit: 150000, chainId: this.chainId };
    let hash, receipt, signed;
    if (holdsKey(active)) {
      signed = await active.signTransaction(
        await active.populateTransaction(request),
      );
      hash = Transaction.from(signed).hash;
    }
    try {
      if (signed) await active.provider.broadcastTransaction(signed);
      else hash = (await active.sendTransaction(request)).hash;
    } catch (error) {
      // A node may mine the reverting transaction and report the revert at submission.
      receipt = error?.receipt;
      if (!hash && !receipt) {
        const after = await this.asset(uuid);
        return { status: "REJECTED", reason, signer: from, operation, uuid, before, after, onChain: false };
      }
    }
    for (let i = 0; !receipt && i < 90; i++) {
      receipt = await this.read((p) => p.getTransactionReceipt(hash));
      if (!receipt) await new Promise((r) => setTimeout(r, 2000));
    }
    if (!receipt) throw new Error("The rejected attempt has not been included yet. Check transaction " + hash + ".");
    if (receipt.status !== 0) throw new Error("The operation unexpectedly succeeded.");
    const after = await this.asset(uuid);
    return {
      status: "REJECTED",
      reason,
      signer: from,
      operation,
      uuid,
      hash: receipt.hash ?? hash,
      blockNumber: receipt.blockNumber,
      before,
      after,
      onChain: true,
    };
  }
  // Local development only: gives a browser-held keystore account test ETH for gas.
  async fundLocal(account, ether = "10") {
    if (!this.isLocal())
      throw new Error("Test funding is only available on the local development chain.");
    const wei = BigInt(Math.round(Number(ether) * 1e6)) * 10n ** 12n;
    return this.read((p) =>
      p.send("hardhat_setBalance", [getAddress(account), toQuantity(wei)]),
    );
  }
  async localWallet(index) {
    if (
      this.chainId !== 31337 ||
      this.endpoints.some((e) => !isLoopback(new URL(e.url).hostname))
    )
      throw new Error("Development wallets require a loopback local network.");
    if (!Number.isInteger(index) || index < 0 || index > 3)
      throw new Error("Select a development identity.");
    const signer = await this.read((p) => p.getSigner(index));
    this.localAccounts.set(signer, await signer.getAddress());
    return signer;
  }
  async injectedWallet(injected) {
    if (!injected?.request)
      throw new Error("Install or enable a browser wallet.");
    requireChain(
      await injected.request({ method: "eth_chainId" }),
      this.chainId,
    );
    const accounts = await injected.request({ method: "eth_requestAccounts" });
    if (!accounts?.length) throw new Error("Select a wallet account.");
    assertSigningAccount(this.chainId, accounts[0]);
    return new BrowserProvider(injected, "any").getSigner(accounts[0]);
  }
  async write(signer, method, args) {
    const local = this.localAccounts.get(signer);
    const active =
      holdsKey(signer)
        ? signer.connect(await this.read(async (p) => p))
        : local
          ? await this.read((p) => p.getSigner(local))
          : signer;
    if (!active?.provider) throw new Error("Connect a wallet.");
    requireChain(await active.provider.send("eth_chainId", []), this.chainId);
    assertSigningAccount(this.chainId, await active.getAddress());
    if ((await active.provider.getCode(this.address)) === "0x")
      throw new Error("No registry is deployed at the configured address.");
    // Once submission begins it may already be accepted. Never repeat a wallet request.
    return this.contract(active)[method](...args, { chainId: this.chainId });
  }
  issue(signer, uuid, to, metadata) {
    return this.write(signer, "issue", [
      encodeUuid(uuid),
      getAddress(to),
      { description: "", ...metadata },
    ]);
  }
  transfer(signer, uuid, to, version) {
    return this.write(signer, "transfer", [
      encodeUuid(uuid),
      getAddress(to),
      version,
    ]);
  }
  redeem(signer, uuid, version) {
    return this.write(signer, "redeem", [encodeUuid(uuid), version]);
  }
  transaction(hash) {
    return this.read(async (p) => {
      const receipt = await p.getTransactionReceipt(hash);
      if (!receipt) return { status: "pending" };
      const { blockNumber } = receipt;
      if (receipt.status !== 1) return { status: "failed", blockNumber };
      const finalized = await p.send("eth_getBlockByNumber", [
        "finalized",
        false,
      ]);
      if (finalized && Number(finalized.number) >= blockNumber) {
        const canonical = await p.send("eth_getBlockByNumber", [
          toQuantity(blockNumber),
          false,
        ]);
        if (canonical?.hash === receipt.blockHash)
          return { status: "finalized", blockNumber };
      }
      return { status: "confirmed", blockNumber };
    });
  }
}
