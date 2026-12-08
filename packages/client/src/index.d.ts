import type {
  Contract,
  Eip1193Provider,
  Interface,
  JsonRpcProvider,
  Signer,
  Transaction,
  TransactionResponse,
} from "ethers";
export type Metadata = {
  name: string;
  gpuModel: string;
  gpuCount: number;
  durationMinutes: number;
  cluster: string;
  description?: string;
};
export interface Asset extends Required<Metadata> {
  uuid: string;
  owner: string;
  status: "ACTIVE" | "REDEEMED";
  version: number;
  createdAt: number;
}
export type HistoryEntry = {
  uuid: string;
  operation: "ISSUE" | "TRANSFER" | "REDEEM";
  from: string;
  to: string;
  hash: string;
  logIndex: number;
  blockNumber: number;
  timestamp: number;
  version: number;
};
export type ClientConfig = {
  chainId: number;
  address: string;
  deploymentBlock: number;
  rpcUrls: string[];
  timeoutMs?: number;
};
export type Health = {
  label: string;
  healthy: boolean;
  chainId?: number;
  blockNumber?: number;
  error?: string;
};
export type Verification = {
  asset: Asset;
  blockNumber: number;
  blockHash: string;
  sources: string[];
};
export type TransactionState = {
  status: "pending" | "confirmed" | "failed" | "finalized";
  blockNumber?: number;
};
export type SourceRead = {
  source: string;
  url: string;
  chainId: number;
  registry: string;
  asset: Asset;
  blockNumber: number;
  blockHash: string;
};
export type Rejection = {
  status: "REJECTED";
  reason: string;
  signer: string;
  operation: "transfer" | "redeem";
  uuid: string;
  hash?: string;
  blockNumber?: number;
  before: Asset;
  after: Asset;
  onChain: boolean;
};
export type Envelope = { uuid: string; version: number; raw: string[] };
export type Submission = { hash: string; outcome: string };
export type EndpointInfo = { url: string; label: string; provider: JsonRpcProvider };
export function prepareTransfers(input: {
  signer: Signer;
  provider: JsonRpcProvider;
  chainId: number;
  address: string;
  uuid: string;
  version: number | string;
  recipients: string[];
}): Promise<Envelope>;
export function inspectEnvelope(
  envelope: Envelope,
  deployment: { address: string; chainId: number },
): Transaction[];
export function protocolRejection(error: unknown): boolean;
export function submitExact(
  provider: JsonRpcProvider,
  tx: Transaction,
): Promise<Submission>;
export function negativeCall(
  operation: "transfer" | "redeem",
  uuid: string,
  version: number,
  recipient?: string,
): string;
export const registryInterface: Interface;
export function encodeUuid(uuid: string): string;
export function decodeUuid(id: string): string;
export function errorMessage(error: unknown): string;
export function isLoopback(host: string): boolean;
export class RegistryClient {
  constructor(config: ClientConfig);
  readonly chainId: number;
  readonly address: string;
  readonly deploymentBlock: number;
  readonly endpoints: EndpointInfo[];
  check(endpoint: EndpointInfo): Promise<JsonRpcProvider>;
  read<T>(fn: (provider: JsonRpcProvider) => Promise<T>): Promise<T>;
  setOutage(index: number, down: boolean): void;
  outage(index: number): boolean;
  isLocal(): boolean;
  readFrom(index: number, uuid: string): Promise<SourceRead>;
  attempt(
    signer: Signer,
    operation: "transfer" | "redeem",
    uuid: string,
    recipient?: string,
  ): Promise<Rejection>;
  fundLocal(account: string, ether?: string): Promise<unknown>;
  issuer(): Promise<string>;
  balance(address: string): Promise<string>;
  asset(uuid: string): Promise<Asset>;
  listAssets(): Promise<Asset[]>;
  history(uuid?: string): Promise<HistoryEntry[]>;
  health(): Promise<Health[]>;
  verify(uuid: string, minBlock?: number): Promise<Verification>;
  localWallet(index: number): Promise<Signer>;
  injectedWallet(injected: Eip1193Provider): Promise<Signer>;
  issue(
    signer: Signer,
    uuid: string,
    to: string,
    metadata: Metadata,
  ): Promise<TransactionResponse>;
  transfer(
    signer: Signer,
    uuid: string,
    to: string,
    version: number,
  ): Promise<TransactionResponse>;
  redeem(
    signer: Signer,
    uuid: string,
    version: number,
  ): Promise<TransactionResponse>;
  transaction(hash: string): Promise<TransactionState>;
  contract(runner: Signer | JsonRpcProvider): Contract;
}

export function assertSigningAccount(chainId: number, address: string): void;
