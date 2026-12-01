import type {
  Contract,
  Eip1193Provider,
  Interface,
  JsonRpcProvider,
  Signer,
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
