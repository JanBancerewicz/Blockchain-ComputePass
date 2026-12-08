import React, { useEffect, useState } from "react";
import { roles, type Registry } from "./registry";
import type { Asset, Rejection } from "@computepass/client";
import { DataList, same } from "./allocations";

export type Account = { name: string; address: string };
// Named accounts the console knows: unlocked keystores, then local development identities.
export function useAccounts(r: Registry) {
  const [dev, setDev] = useState<Account[]>([]);
  const connection = r.connection;
  useEffect(() => {
    let current = true;
    if (connection?.chainId === 31337) {
      Promise.all(
        roles.map(async (name, i) => ({
          name,
          address: await (await connection.client.localWallet(i)).getAddress(),
        })),
      )
        .then((list) => {
          if (current) setDev(list);
        })
        .catch(() => {
          if (current) setDev([]);
        });
    }
    return () => {
      current = false;
    };
  }, [connection]);
  return [
    ...r.keystores.map((k) => ({ name: k.name, address: k.address })),
    ...dev,
  ];
}
export function nameOf(accounts: Account[], address?: string) {
  return accounts.find((a) => same(a.address, address))?.name;
}
export function Who({ accounts, address }: { accounts: Account[]; address: string }) {
  const name = nameOf(accounts, address);
  return (
    <span className="who">
      {name && <strong>{name}</strong>}
      <code>{address}</code>
    </span>
  );
}
export function Outcome({
  status,
  title,
  rows,
}: {
  status: "SUCCESS" | "REJECTED" | "FAILED";
  title: string;
  rows: [string, React.ReactNode][];
}) {
  return (
    <div className={"outcome " + status.toLowerCase()} role="status">
      <div className="outcome-head">
        <span className="outcome-badge">{status}</span>
        <strong>{title}</strong>
      </div>
      <DataList rows={rows} />
    </div>
  );
}
export function stateText(a: Asset) {
  return a.status + " · version " + a.version;
}
export function RejectionView({
  result,
  accounts,
}: {
  result: Rejection;
  accounts: Account[];
}) {
  return (
    <Outcome
      status="REJECTED"
      title={
        "Contract refused " +
        result.operation +
        " (" +
        result.reason +
        ")"
      }
      rows={[
        ["Reason", <code>{result.reason}</code>],
        ["Signed by", <Who accounts={accounts} address={result.signer} />],
        [
          "Transaction",
          result.hash ? <code>{result.hash}</code> : "Refused before inclusion",
        ],
        ["Block", result.blockNumber ?? "—"],
        ["Receipt status", result.onChain ? "0 (reverted)" : "—"],
        ["Owner before", <Who accounts={accounts} address={result.before.owner} />],
        ["Owner after", <Who accounts={accounts} address={result.after.owner} />],
        ["State before", stateText(result.before)],
        ["State after", stateText(result.after)],
      ]}
    />
  );
}
