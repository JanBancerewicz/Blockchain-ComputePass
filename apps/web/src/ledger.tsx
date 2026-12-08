import mark from "./mark.svg";
import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  CircleCheck,
  ExternalLink,
  Globe2,
  History,
  Network,
  Plus,
  Radio,
  ShieldCheck,
  X,
} from "lucide-react";
import { errorMessage } from "@computepass/client";
import type { Asset, HistoryEntry, Verification } from "@computepass/client";
import type { Registry } from "./registry";
import { netName } from "./registry";
import { DataList, Empty, date, short } from "./allocations";
import { Who, useAccounts, type Account } from "./outcome";

export function Modal({
  title,
  children,
  close,
  locked = false,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) close();
      }}
      onClick={(e) => {
        if (!locked && e.target === ref.current) {
          const r = ref.current!.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
    >
      <div className="dialog-title">
        <h2>{title}</h2>
        <button
          className="icon-btn"
          aria-label="Close dialog"
          disabled={locked}
          onClick={close}
        >
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Hash({
  value,
  chainId,
  kind = "tx",
}: {
  value: string;
  chainId?: number;
  kind?: "tx" | "address" | "block";
}) {
  return chainId === 11155111 ? (
    <a
      className="hash"
      href={"https://sepolia.etherscan.io/" + kind + "/" + value}
      target="_blank"
      rel="noreferrer"
    >
      {value}
      <ExternalLink size={12} />
    </a>
  ) : (
    <code>{value}</code>
  );
}
const verbs = { ISSUE: "Issued", TRANSFER: "Transferred", REDEEM: "Redeemed" };
const opIcons = { ISSUE: Plus, TRANSFER: ArrowLeftRight, REDEEM: Check };
export function Ledger({
  events,
  assets,
  chainId,
  compact = false,
  ascending = false,
  accounts = [],
}: {
  events: HistoryEntry[];
  assets: Asset[];
  chainId?: number;
  compact?: boolean;
  ascending?: boolean;
  accounts?: Account[];
}) {
  const ordered = [...events].sort(
    (a, b) =>
      (ascending ? 1 : -1) *
      (a.blockNumber - b.blockNumber || a.logIndex - b.logIndex),
  );
  const names = new Map(assets.map((a) => [a.uuid, a.name]));
  if (!ordered.length)
    return (
      <Empty title="No operations recorded">
        Confirmed registry events appear here.
      </Empty>
    );
  return (
    <ol className={"ledger " + (compact ? "compact" : "")}>
      {(compact ? ordered.slice(0, 4) : ordered).map((e) => {
        const Icon = opIcons[e.operation];
        return (
          <li key={e.hash + e.logIndex}>
            <span className={"op " + e.operation.toLowerCase()}>
              <Icon size={16} />
            </span>
            <div>
              <div className="event-title">
                <strong>{verbs[e.operation]}</strong>
                <span>Block {e.blockNumber}</span>
              </div>
              <a className="event-asset" href={"#allocation/" + e.uuid}>
                {names.get(e.uuid) || short(e.uuid)}
              </a>
              {!compact && (
                <details className="proof">
                  <summary>Transaction evidence</summary>
                  <div className="event-proof">
                    <span>Sender</span>
                    <Who accounts={accounts} address={e.from} />
                    <span>Recipient</span>
                    <Who accounts={accounts} address={e.to} />
                    <span>Transaction</span>
                    <Hash value={e.hash} chainId={chainId} />
                    <span>Log index</span>
                    <code>{e.logIndex}</code>
                  </div>
                </details>
              )}
              <small>{date(e.timestamp)}</small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
export function Activity({ r }: { r: Registry }) {
  const [filter, setFilter] = useState("");
  const accounts = useAccounts(r);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>
          <History />
          Registry events
        </h2>
        <select
          aria-label="Filter by allocation"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">All allocations</option>
          {r.data.assets.map((a) => (
            <option key={a.uuid} value={a.uuid}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <Ledger
        events={r.data.events.filter((e) => !filter || e.uuid === filter)}
        assets={r.data.assets}
        accounts={accounts}
        chainId={r.connection?.chainId}
      />
    </section>
  );
}
export function Diagnostics({ r }: { r: Registry }) {
  const [id, choose] = useState(""),
    [minBlock, setMinBlock] = useState(""),
    [result, setResult] = useState<Verification>(),
    [error, fail] = useState(""),
    [busy, checking] = useState(false);
  const c = r.connection,
    health = r.data.health;
  const accounts = useAccounts(r);
  async function verify() {
    if (!c || !id) return;
    checking(true);
    fail("");
    setResult(undefined);
    try {
      setResult(await c.client.verify(id, Number(minBlock) || 0));
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      checking(false);
    }
  }
  return (
    <div className="diagnostics">
      <section className="panel">
        <div className="panel-head">
          <h2>
            <Network />
            Registry connection
          </h2>
          <button onClick={() => void r.refresh()}>
            <Radio size={15} /> Check health
          </button>
        </div>
        <DataList
          rows={[
            ["Network", c ? netName(c.chainId) : "Unavailable"],
            ["Chain ID", c?.chainId ?? "—"],
            [
              "Contract",
              c ? (
                <Hash value={c.address} kind="address" chainId={c.chainId} />
              ) : (
                "—"
              ),
            ],
            ["Deployment block", c?.deploymentBlock ?? "—"],
            [
              "Issuer",
              r.data.issuer ? (
                <Hash
                  value={r.data.issuer}
                  kind="address"
                  chainId={c?.chainId}
                />
              ) : (
                "—"
              ),
            ],
          ]}
        />
      </section>
      <section className="panel">
        <div className="panel-head">
          <h2>
            <Globe2 />
            RPC endpoints
          </h2>
        </div>
        <div className="rpc-grid">
          {["Primary", "Secondary"].map((label, i) => (
            <div key={label}>
              <div className="split">
                <strong>{label}</strong>
                <span
                  className={
                    "status " + (health[i]?.healthy ? "active" : "redeemed")
                  }
                >
                  <i />
                  {health[i]
                    ? health[i].healthy
                      ? "Available"
                      : "Unavailable"
                    : "Unknown"}
                </span>
              </div>
              <small>Latest observed block</small>
              <code>{health[i]?.blockNumber ?? "—"}</code>
              <small>{c?.endpoints[i]}</small>
              <button
                aria-label={(r.outages[i] ? "Restore " : "Take offline ") + label}
                onClick={() => void r.setOutage(i, !r.outages[i])}
              >
                {r.outages[i] ? "Restore " + label : "Take " + label + " offline"}
              </button>
              {r.outages[i] && (
                <small className="outage-note">
                  Simulated outage: the console now sends {label} requests to an
                  unreachable address.
                </small>
              )}
            </div>
          ))}
        </div>
        <p className="panel-note">
          {c?.chainId === 31337
            ? "Local endpoints can share a Hardhat node. Independent-provider evidence requires Sepolia."
            : "Independent endpoints must agree at the same finalized block."}{" "}
          {health.length > 1 && !health[0].healthy && health[1].healthy
            ? "The secondary endpoint is serving reads."
            : "Reads use the secondary endpoint if the primary fails."}
        </p>
      </section>
      <section className="panel">
        <div className="panel-head">
          <h2>
            <ShieldCheck />
            Independent verification
          </h2>
        </div>
        <div className="form-body">
          <p>
            Compare the owner, status and allocation metadata returned by both
            RPC endpoints at their common finalized block. Enter the inclusion
            block to require finality at or after it.
          </p>
          <div className="form-grid">
            <label>
              Allocation UUID
              <input
                className="mono"
                list="verify-uuids"
                value={id}
                disabled={busy}
                placeholder="Paste a UUID"
                onChange={(e) => {
                  choose(e.target.value.trim());
                  setResult(undefined);
                  fail("");
                }}
              />
              <datalist id="verify-uuids">
                {r.data.assets.map((a) => (
                  <option key={a.uuid} value={a.uuid}>
                    {a.name} · {short(a.uuid)}
                  </option>
                ))}
              </datalist>
            </label>
            <label>
              At or after block (inclusion height)
              <input
                type="number"
                min="0"
                value={minBlock}
                disabled={busy}
                placeholder="Optional"
                onChange={(e) => setMinBlock(e.target.value)}
              />
            </label>
          </div>
          <button
            className="primary"
            disabled={!id || busy}
            onClick={() => void verify()}
          >
            <ShieldCheck size={16} />
            {busy ? "Verifying…" : "Verify allocation"}
          </button>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          {result && (
            <div className="verification" role="status">
              <h3>
                <CircleCheck size={18} /> Sources agree
              </h3>
              <DataList
                rows={[
                  ["Block", result.blockNumber],
                  [
                    "Block hash",
                    <Hash
                      value={result.blockHash}
                      kind="block"
                      chainId={c?.chainId}
                    />,
                  ],
                  ["Owner", <Who accounts={accounts} address={result.asset.owner} />],
                  ["Status", result.asset.status],
                  ["Version", result.asset.version],
                  ["Sources", result.sources.join(", ")],
                ]}
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
export function About() {
  return (
    <section className="panel about">
      <img className="about-mark" src={mark} alt="" />
      <h2>ComputePass</h2>
      <p>
        A decentralized registry of transferable, single-use GPU compute
        allocations. Ownership, transfers and redemptions are recorded on an
        Ethereum-compatible blockchain. Resource execution is simulated.
      </p>
      <section className="demo-guide">
        <h3>Demonstrate the registry</h3>
        <ol>
          <li>
            Open Wallet and select Issuer on the local network to create an
            allocation.
          </li>
          <li>
            Switch to its owner to transfer it. Connect as the recipient to
            redeem it.
          </li>
          <li>
            Open Network to compare the recorded owner and status across both
            endpoints.
          </li>
        </ol>
        <details>
          <summary>Acceptance and testnet commands</summary>
          <p>
            From the project directory, run the isolated local scenarios or
            check Sepolia connectivity.
          </p>
          <pre>npm run test:integration{"\n"}npm run check:sepolia</pre>
        </details>
      </section>
      <h3>Project authors</h3>
      <ul>
        {[
          "Jan Bancerewicz",
          "Krzysztof Kondracki",
          "Kacper Iterman",
          "Jakub Kalinowski",
        ].map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <a
        href="https://github.com/JanBancerewicz/Blockchain-ComputePass"
        target="_blank"
        rel="noreferrer"
      >
        Project repository <ExternalLink size={15} />
      </a>
    </section>
  );
}
