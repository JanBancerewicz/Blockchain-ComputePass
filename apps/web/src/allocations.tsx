import React from "react";
import {
  ArrowUpRight,
  CheckCheck,
  CircleCheck,
  Cpu,
  Layers3,
  Search,
} from "lucide-react";
import { useState } from "react";
import type { Asset } from "@computepass/client";

export const hours = (a: Asset) => (a.gpuCount * a.durationMinutes) / 60;
export const number = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const short = (s: string) =>
  s.length > 18 ? s.slice(0, 7) + "…" + s.slice(-5) : s;
export const date = (timestamp: number) =>
  new Date(timestamp * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export const same = (a?: string, b?: string) =>
  Boolean(a && b && a.toLowerCase() === b.toLowerCase());
export function totals(assets: Asset[]) {
  const active = assets.filter((a) => a.status === "ACTIVE");
  return {
    active: active.length,
    redeemed: assets.length - active.length,
    hours: active.reduce((sum, a) => sum + hours(a), 0),
  };
}
export function selectAssets(
  assets: Asset[],
  search: string,
  status: string,
  sort: string,
) {
  const query = search.trim().toLowerCase();
  return assets
    .filter(
      (a) =>
        (status === "ALL" || a.status === status) &&
        [a.name, a.gpuModel, a.uuid, a.cluster].some((field) =>
          field.toLowerCase().includes(query),
        ),
    )
    .sort((a, b) =>
      sort === "capacity"
        ? hours(b) - hours(a)
        : sort === "name"
          ? a.name.localeCompare(b.name)
          : b.createdAt - a.createdAt,
    );
}
export function Status({ status }: { status: Asset["status"] }) {
  return (
    <span className={"status " + status.toLowerCase()}>
      <i />
      {status === "ACTIVE" ? "Active" : "Redeemed"}
    </span>
  );
}
export function Receipt({ asset }: { asset: Asset }) {
  if (asset.status !== "REDEEMED") return null;
  return (
    <section className="panel receipt">
      <CheckCheck aria-hidden="true" />
      <div>
        <h2>Simulated execution receipt</h2>
        <p>
          The registry recorded redemption of {number(hours(asset))} GPU-hours.
          Actual GPU execution is simulated.
        </p>
        <small>Recorded owner</small>
        <code>{asset.owner}</code>
      </div>
    </section>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <Layers3 size={25} />
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}
export function AssetRows({ assets }: { assets: Asset[] }) {
  return (
    <div className="asset-list">
      {assets.map((a) => (
        <a key={a.uuid} className="asset-row" href={"#allocation/" + a.uuid}>
          <span className="icon-tile">
            <Cpu size={21} />
          </span>
          <span className="asset-name">
            <strong>{a.name}</strong>
            <small>
              {a.gpuCount} × {a.gpuModel} · {a.cluster}
            </small>
            <code>{short(a.uuid)}</code>
          </span>
          <span className="duration">
            {number(a.durationMinutes / 60)} h<small>duration</small>
          </span>
          <Status status={a.status} />
          <ArrowUpRight size={16} />
        </a>
      ))}
    </div>
  );
}
export function Inventory({
  assets,
  connected,
  wallet,
}: {
  assets: Asset[];
  connected: boolean;
  wallet: () => void;
}) {
  const [query, search] = useState(""),
    [status, filter] = useState("ALL"),
    [sort, order] = useState("recent");
  const results = selectAssets(assets, query, status, sort);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>
          <Layers3 />
          Owned allocations
        </h2>
        <span className="count">{assets.length}</span>
      </div>
      <div className="filters">
        <label className="search">
          <Search size={16} />
          <input
            aria-label="Search allocations"
            placeholder="Search name, GPU, cluster or UUID"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="REDEEMED">Redeemed</option>
        </select>
        <select
          aria-label="Sort allocations"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option value="recent">Newest first</option>
          <option value="capacity">Largest capacity</option>
          <option value="name">Name A–Z</option>
        </select>
      </div>
      {results.length ? (
        <AssetRows assets={results} />
      ) : (
        <Empty
          title={
            connected
              ? "No matching allocations"
              : "Connect a wallet to see your allocations"
          }
        >
          {connected ? (
            "Allocations issued or transferred to this wallet appear here."
          ) : (
            <button onClick={wallet}>Choose wallet</button>
          )}
        </Empty>
      )}
    </section>
  );
}
export function Distribution({ assets }: { assets: Asset[] }) {
  const groups = new Map<string, number>();
  for (const asset of assets.filter((a) => a.status === "ACTIVE"))
    groups.set(
      asset.gpuModel,
      (groups.get(asset.gpuModel) ?? 0) + hours(asset),
    );
  const sum = [...groups.values()].reduce((s, n) => s + n, 0);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>
          <Cpu />
          GPU distribution
        </h2>
      </div>
      <div className="distribution">
        {groups.size ? (
          [...groups]
            .sort((a, b) => b[1] - a[1])
            .map(([model, capacity]) => (
              <div key={model}>
                <div className="split">
                  <strong>{model}</strong>
                  <span>{number(capacity)} GPU-h</span>
                </div>
                <div className="bar">
                  <i style={{ width: (capacity / sum) * 100 + "%" }} />
                </div>
              </div>
            ))
        ) : (
          <Empty title="No active GPU capacity">
            GPU models appear as allocations become active.
          </Empty>
        )}
      </div>
    </section>
  );
}
export function DataList({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="data-list">
      {rows.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Summary({
  assets,
  registry,
  ready,
}: {
  assets: Asset[];
  registry: boolean;
  ready: boolean;
}) {
  const t = totals(assets);
  return (
    <section className="capacity">
      <div className="capacity-content">
        <div className="capacity-label">
          <Cpu size={19} />
          {registry ? "Registry compute capacity" : "Your compute capacity"}
        </div>
        <div className="big-number">
          {ready ? number(t.hours) : "—"} <span>GPU-hours</span>
        </div>
        <div className="capacity-stats">
          <span>
            <i className="dot" /> {ready ? t.active : "—"} active
          </span>
          <span>
            <CircleCheck size={14} /> {ready ? t.redeemed : "—"} redeemed
          </span>
        </div>
      </div>
      <div className="hardware" aria-hidden="true">
        <div className="board">
          <div className="bus" />
          <div className="chip">
            <i />
            <span>CP</span>
            <i />
          </div>
          <div className="bank" />
          <div className="bank second" />
        </div>
      </div>
    </section>
  );
}
