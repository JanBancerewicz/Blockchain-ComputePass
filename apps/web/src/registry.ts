import { useCallback, useEffect, useRef, useState } from "react";
import { RegistryClient, errorMessage } from "@computepass/client";
import type { Asset, Health, HistoryEntry } from "@computepass/client";
import type { Eip1193Provider, Signer } from "ethers";

type Injected = Eip1193Provider & {
  on?(event: string, handler: () => void): void;
  removeListener?(event: string, handler: () => void): void;
};
declare global {
  interface Window {
    ethereum?: Injected;
  }
}
export const roles = ["Issuer", "Alice", "Bob", "Charlie"];
export const netName = (id: number) =>
  id === 31337
    ? "Local Hardhat"
    : id === 11155111
      ? "Ethereum Sepolia"
      : "Unsupported network";
export type Connection = {
  client: RegistryClient;
  chainId: number;
  address: string;
  deploymentBlock: number;
};
export type Session = { signer: Signer; address: string; name: string };
export type Snapshot = {
  assets: Asset[];
  events: HistoryEntry[];
  health: Health[];
  issuer: string;
};
const empty: Snapshot = { assets: [], events: [], health: [], issuer: "" };
const env = import.meta.env;
export function useRegistry() {
  const [connection, setConnection] = useState<Connection>();
  const [data, setData] = useState<Snapshot>(empty),
    [ready, setReady] = useState(false);
  const [error, setError] = useState(""),
    [session, setSession] = useState<Session>(),
    [walletError, setWalletError] = useState("");
  const [busy, setBusy] = useState(false),
    [attempt, retry] = useState(0);
  const epoch = useRef(0),
    sessionId = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    async function configure() {
      try {
        const response = await fetch(
          env.VITE_DEPLOYMENT_PATH || "/deployment.json",
          { signal: controller.signal, cache: "no-store" },
        );
        if (
          !response.ok ||
          !(response.headers.get("content-type") ?? "").includes("json")
        )
          throw Error(
            "Deployment manifest unavailable. Start the registry or publish its deployment.json.",
          );
        const manifest = await response.json();
        const chainId = Number(env.VITE_CHAIN_ID || manifest.chainId);
        if (
          ![31337, 11155111].includes(chainId) ||
          chainId !== Number(manifest.chainId)
        )
          throw Error(
            "The deployment and configured network must match a supported chain.",
          );
        const isLocal = chainId === 31337;
        const primary =
          env.VITE_RPC_PRIMARY || (isLocal ? "http://127.0.0.1:8545" : "");
        const secondary =
          env.VITE_RPC_SECONDARY || (isLocal ? "http://127.0.0.1:8546" : "");
        if (!primary || !secondary)
          throw Error("Configure both RPC endpoints before using Sepolia.");
        const config = {
          chainId,
          address: manifest.address,
          deploymentBlock: Number(manifest.deploymentBlock),
          rpcUrls: [primary, secondary],
        };
        const client = new RegistryClient(config);
        if (!controller.signal.aborted) {
          setConnection({ client, ...config });
          setError("");
        }
      } catch (e) {
        if (!controller.signal.aborted) setError(errorMessage(e));
      }
    }
    void configure();
    return () => controller.abort();
  }, [attempt]);
  const refresh = useCallback(async () => {
    if (!connection) {
      retry((n) => n + 1);
      return;
    }
    const token = ++epoch.current;
    try {
      const health = await connection.client.health();
      if (token !== epoch.current) return;
      setData((d) => ({ ...d, health }));
      if (!health.some((h) => h.healthy))
        throw Error(
          "No configured RPC endpoint is available on the expected network.",
        );
      const [assets, events, issuer] = await Promise.all([
        connection.client.listAssets(),
        connection.client.history(),
        connection.client.issuer(),
      ]);
      if (token === epoch.current) {
        setData({ assets, events, issuer, health });
        setError("");
        setReady(true);
      }
    } catch (e) {
      if (token === epoch.current) {
        setError(errorMessage(e));
        setReady(false);
      }
    }
  }, [connection]);
  useEffect(() => {
    if (!connection) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      if (!document.hidden) await refresh();
      if (active) timer = setTimeout(poll, 12000);
    }
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
      epoch.current++;
    };
  }, [connection, refresh]);
  const disconnect = useCallback(() => {
    sessionId.current++;
    setSession(undefined);
    setWalletError("");
    setBusy(false);
  }, []);
  useEffect(() => {
    if (session?.name !== "MetaMask") return;
    const injected = window.ethereum;
    const changed = () => {
      disconnect();
      setWalletError(
        "Wallet changed. Reconnect to authorize operations with the current account and network.",
      );
    };
    const events = ["accountsChanged", "chainChanged", "disconnect"];
    events.forEach((event) => injected?.on?.(event, changed));
    return () =>
      events.forEach((event) => injected?.removeListener?.(event, changed));
  }, [session, disconnect]);
  async function connect(name: string) {
    if (!connection) {
      setWalletError("Connect the registry before choosing a signing wallet.");
      return false;
    }
    const token = ++sessionId.current;
    setBusy(true);
    setWalletError("");
    try {
      if (name === "MetaMask" && !window.ethereum)
        throw Error(
          "MetaMask is unavailable. Open this console in a browser with an injected wallet.",
        );
      const signer =
        name === "MetaMask"
          ? await connection.client.injectedWallet(window.ethereum!)
          : await connection.client.localWallet(roles.indexOf(name));
      const address = await signer.getAddress();
      if (token !== sessionId.current) return false;
      setSession({ signer, name, address });
      return true;
    } catch (e) {
      if (token === sessionId.current) setWalletError(errorMessage(e));
      return false;
    } finally {
      if (token === sessionId.current) setBusy(false);
    }
  }
  useEffect(() => {
    if (!session || !connection) return;
    let active = true;
    const update = () =>
      connection.client
        .balance(session.address)
        .then((value) => {
          if (active) setBalance(value);
        })
        .catch(() => {
          if (active) setBalance("");
        });
    void update();
    const timer = setInterval(update, 15000);
    return () => {
      active = false;
      clearInterval(timer);
      setBalance("");
    };
  }, [session, connection]);
  const [balance, setBalance] = useState("");
  return {
    connection,
    data,
    ready,
    error,
    refresh,
    session,
    balance,
    walletError,
    connect,
    disconnect,
    busy,
  };
}
export type Registry = ReturnType<typeof useRegistry>;
