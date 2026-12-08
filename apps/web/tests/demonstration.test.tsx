import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import assert from "node:assert/strict";
import type { Asset, Rejection } from "@computepass/client";
import { Outcome, RejectionView } from "../src/outcome";
import { keystoreName } from "../src/registry";

const asset: Asset = {
  uuid: "11111111-2222-4333-8444-555555555555",
  name: "A1",
  owner: "0x0000000000000000000000000000000000000002",
  gpuModel: "A100",
  gpuCount: 1,
  durationMinutes: 240,
  cluster: "Pool",
  status: "ACTIVE",
  createdAt: 1,
  version: 2,
  description: "",
};
const bob = { name: "Bob (keystore)", address: asset.owner };

test("every operation outcome states SUCCESS, REJECTED or FAILED in text", () => {
  for (const status of ["SUCCESS", "REJECTED", "FAILED"] as const)
    assert.match(
      renderToStaticMarkup(<Outcome status={status} title="t" rows={[]} />),
      new RegExp(">" + status + "<"),
    );
});
test("a rejected attempt shows the contract reason, its transaction and unchanged ownership", () => {
  const result: Rejection = {
    status: "REJECTED",
    reason: "OwnerOnly",
    signer: "0x0000000000000000000000000000000000000003",
    operation: "transfer",
    uuid: asset.uuid,
    hash: "0x" + "ab".repeat(32),
    blockNumber: 42,
    before: asset,
    after: asset,
    onChain: true,
  };
  const html = renderToStaticMarkup(
    <RejectionView result={result} accounts={[bob]} />,
  );
  assert.match(html, /OwnerOnly/);
  assert.match(html, /0x(ab){32}/);
  assert.match(html, /0 \(reverted\)/);
  assert.equal(html.match(/Bob \(keystore\)/g)?.length, 2);
  assert.equal(html.match(/ACTIVE · version 2/g)?.length, 2);
});
test("keystore file names become readable owner labels", () => {
  assert.equal(keystoreName("alice.json"), "Alice (keystore)");
  assert.equal(keystoreName("charlie-keystore.json"), "Charlie (keystore)");
});
