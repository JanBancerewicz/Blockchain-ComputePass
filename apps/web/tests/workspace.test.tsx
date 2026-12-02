import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import assert from "node:assert/strict";
import { totals, selectAssets, Status, Receipt } from "../src/allocations";
import type { Asset } from "@computepass/client";

const pass: Asset = {
  uuid: "11111111-2222-4333-8444-555555555555",
  name: "Multimodal research",
  owner: "0x0000000000000000000000000000000000000001",
  gpuModel: "A100",
  gpuCount: 2,
  durationMinutes: 90,
  cluster: "Atlas",
  status: "ACTIVE",
  createdAt: 123,
  version: 1,
  description: "",
};
const consumed: Asset = {
  ...pass,
  uuid: "22222222-3333-4444-8555-666666666666",
  name: "Archive",
  status: "REDEEMED",
};
test("active capacity is measured in GPU-hours and excludes redeemed rights", () => {
  assert.deepEqual(totals([pass, consumed]), {
    active: 1,
    redeemed: 1,
    hours: 3,
  });
});
test("inventory combines case-insensitive search and status", () => {
  assert.deepEqual(selectAssets([pass, consumed], "ATLAS", "ACTIVE", "name"), [
    pass,
  ]);
  assert.deepEqual(selectAssets([pass], "333-8444", "ALL", "name"), [pass]);
});
test("inventory sorts by available allocation size", () => {
  const larger = { ...pass, gpuCount: 4, name: "Bigger" };
  assert.deepEqual(selectAssets([pass, larger], "", "ALL", "capacity"), [
    larger,
    pass,
  ]);
});
test("status is expressed in text", () => {
  assert.match(renderToStaticMarkup(<Status status="ACTIVE" />), /Active/);
  assert.match(renderToStaticMarkup(<Status status="REDEEMED" />), /Redeemed/);
});
test("only consumed rights produce a simulated receipt with preserved ownership", () => {
  assert.equal(renderToStaticMarkup(<Receipt asset={pass} />), "");
  const output = renderToStaticMarkup(<Receipt asset={consumed} />);
  assert.match(output, /Simulated execution receipt/);
  assert.match(output, new RegExp(pass.owner));
});
test("resource rows expose hardware, duration and pool under comparable column headings", async () => {
  const { AssetRows } = await import("../src/allocations");
  const html = renderToStaticMarkup(<AssetRows assets={[pass]} />);
  for (const column of ["Allocation", "Hardware", "Pool", "Duration", "Status"])
    assert.match(html, new RegExp("<th[^>]*>" + column + "</th>"));
  assert.match(html, /1.5 h/);
});
