import React from "react";
import { ArrowUpRight, CheckCheck, Layers3, Search } from "lucide-react";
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
    <table className="resource-table">
      <thead>
        <tr>
          {["Allocation", "Hardware", "Pool", "Duration", "Status"].map(
            (label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ),
          )}
        </tr>
      </thead>
      <tbody>
        {assets.map((a) => (
          <tr key={a.uuid}>
            <td className="resource-name">
              <a href={"#allocation/" + a.uuid}>
                <strong>{a.name}</strong>
                <ArrowUpRight size={14} />
              </a>
              <code title={a.uuid}>{short(a.uuid)}</code>
            </td>
            <td className="machine">
              <span>
                {a.gpuCount} × {a.gpuModel}
              </span>
            </td>
            <td className="pool">{a.cluster}</td>
            <td className="duration">{number(a.durationMinutes / 60)} h</td>
            <td className="state">
              <Status status={a.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Inventory({
  assets,
  connected,
  wallet,
  registry = false,
}: {
  assets: Asset[];
  connected: boolean;
  wallet: () => void;
  registry?: boolean;
}) {
  const [query, search] = useState(""),
    [status, filter] = useState("ALL"),
    [sort, order] = useState("recent");
  const results = selectAssets(assets, query, status, sort);
  return (
    <section className="panel inventory">
      <div className="panel-head">
        <h2>{registry ? "Allocation register" : "Owned allocations"}</h2>
        <span className="count">
          {results.length === assets.length
            ? assets.length
            : results.length + " of " + assets.length}
        </span>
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
            assets.length
              ? "No matching allocations"
              : connected || registry
                ? "No allocations yet"
                : "Connect a wallet to see your allocations"
          }
        >
          {assets.length ? (
            <button
              onClick={() => {
                search("");
                filter("ALL");
              }}
            >
              Clear filters
            </button>
          ) : connected || registry ? (
            "New allocations appear here after confirmation."
          ) : (
            <button onClick={wallet}>Choose wallet</button>
          )}
        </Empty>
      )}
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
  const capacity = new Map<string, number>();
  for (const asset of assets)
    if (asset.status === "ACTIVE")
      capacity.set(
        asset.gpuModel,
        (capacity.get(asset.gpuModel) ?? 0) + hours(asset),
      );
  const models = [...capacity].sort((a, b) => b[1] - a[1]);
  return (
    <section className="capacity" aria-label="Compute capacity">
      <div className="capacity-total">
        <h2>{registry ? "Registry capacity" : "Your capacity"}</h2>
        <p className="measure">
          {ready ? number(t.hours) : "—"} <span>GPU-hours</span>
        </p>
        <div className="capacity-states">
          <span>
            <i className="dot" /> {ready ? t.active : "—"} active
          </span>
          <span>{ready ? t.redeemed : "—"} redeemed</span>
        </div>
      </div>
      <div className="capacity-plot">
        <div className="plot-title">
          <h3>Capacity by accelerator</h3>
          <span>GPU-hours</span>
        </div>
        {ready && models.length ? (
          <ul>
            {models.map(([model, value]) => (
              <li key={model}>
                <span>{model}</span>
                <div className="meter">
                  <i style={{ width: (100 * value) / t.hours + "%" }} />
                </div>
                <b>{number(value)}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {ready
              ? "No active capacity in this view."
              : "Reading hardware allocations…"}
          </p>
        )}
      </div>
    </section>
  );
}
