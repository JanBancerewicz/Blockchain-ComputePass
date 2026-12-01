const assert = require("node:assert/strict");
const { ethers } = require("hardhat");

const id = "0x550e8400e29b41d4a716446655440000";
const otherId = "0x550e8400e29b41d4a716446655440001";
const metadata = {
  name: "LLM benchmark", gpuModel: "NVIDIA A100", gpuCount: 1,
  durationMinutes: 240, cluster: "Research", description: "Simulation allocation",
};

describe("ComputePass registry", function () {
  let registry, issuer, alice, bob, charlie;

  beforeEach(async () => {
    [issuer, alice, bob, charlie] = await ethers.getSigners();
    registry = await ethers.deployContract("ComputePass");
    await registry.waitForDeployment();
  });

  async function issue() {
    return registry.issue(id, alice.address, metadata);
  }

  async function rejects(action, error) {
    await assert.rejects(action, (err) => {
      assert.equal(registry.interface.parseError(err.data).name, error);
      return true;
    });
  }

  async function event(tx, name, args) {
    const receipt = await (await tx).wait();
    assert.equal(receipt.status, 1);
    assert.equal(receipt.logs.length, 1);
    const decoded = registry.interface.parseLog(receipt.logs[0]);
    assert.equal(decoded.name, name);
    assert.deepEqual([...decoded.args], args);
    return receipt;
  }

  it("issues to the designated owner with complete metadata and an indexed event", async () => {
    const receipt = await event(issue(), "Issued", [id, issuer.address, alice.address, 1n]);
    const asset = await registry.getAsset(id);
    assert.deepEqual([...asset].slice(0, 5), [
      id, alice.address, 0n, 1n, BigInt((await ethers.provider.getBlock(receipt.blockNumber)).timestamp),
    ]);
    assert.deepEqual([...asset.metadata], ["LLM benchmark", "NVIDIA A100", 1n, 240n, "Research", "Simulation allocation"]);
    assert.equal(await registry.exists(id), true);
    assert.equal(await registry.assetIdAt(0), id);
    assert.equal((await registry.queryFilter(registry.filters.Issued(id, null, alice.address))).length, 1);
  });

  it("rejects unauthorized issuance and duplicate identifiers", async () => {
    await rejects(registry.connect(alice).issue(id, alice.address, metadata), "IssuerOnly");
    await issue();
    await rejects(registry.issue(id, bob.address, metadata), "AlreadyExists");
    assert.equal(await registry.assetCount(), 1n);
    assert.equal((await registry.getAsset(id)).owner, alice.address);
  });

  it("rejects the nil UUID and zero owner", async () => {
    await rejects(registry.issue("0x" + "00".repeat(16), alice.address, metadata), "InvalidId");
    await rejects(registry.issue(id, ethers.ZeroAddress, metadata), "InvalidRecipient");
  });

  for (const [field, value] of [
    ["name", ""], ["name", " \t "], ["name", "a".repeat(97)], ["gpuModel", ""],
    ["gpuModel", "a".repeat(65)], ["gpuCount", 0], ["durationMinutes", 0],
    ["cluster", ""], ["cluster", "a".repeat(97)], ["description", "a".repeat(513)],
  ]) {
    it(`rejects invalid ${field} (${String(value).length} characters)`, async () => {
      await rejects(registry.issue(id, alice.address, { ...metadata, [field]: value }), "InvalidMetadata");
      assert.equal(await registry.assetCount(), 0n);
    });
  }

  it("distinguishes nonexistent assets from active entries", async () => {
    assert.equal(await registry.exists(id), false);
    await rejects(registry.getAsset(id), "UnknownAsset");
    await rejects(registry.transfer(id, bob.address, 0), "UnknownAsset");
    await rejects(registry.redeem(id, 0), "UnknownAsset");
    await rejects(registry.assetIdAt(0), "InvalidIndex");
  });

  it("transfers atomically and invalidates the previous owner's authorization", async () => {
    await issue();
    await event(registry.connect(alice).transfer(id, bob.address, 1), "Transferred", [id, alice.address, bob.address, 2n]);
    assert.equal((await registry.getAsset(id)).owner, bob.address);
    await rejects(registry.connect(alice).transfer(id, charlie.address, 1), "OwnerOnly");
    await rejects(registry.connect(alice).redeem(id, 2), "OwnerOnly");
  });

  it("prevents third parties, including the issuer, from transferring or redeeming", async () => {
    await issue();
    for (const account of [issuer, bob]) {
      await rejects(registry.connect(account).transfer(id, charlie.address, 1), "OwnerOnly");
      await rejects(registry.connect(account).redeem(id, 1), "OwnerOnly");
    }
    await rejects(registry.connect(alice).transfer(id, ethers.ZeroAddress, 1), "InvalidRecipient");
    await rejects(registry.connect(alice).transfer(id, alice.address, 1), "InvalidRecipient");
    assert.equal((await registry.getAsset(id)).version, 1n);
  });

  it("rejects stale operations even after a transfer back to the original owner", async () => {
    await issue();
    await registry.connect(alice).transfer(id, bob.address, 1);
    await registry.connect(bob).transfer(id, alice.address, 2);
    await rejects(registry.connect(alice).transfer(id, charlie.address, 1), "VersionMismatch");
    await rejects(registry.connect(alice).redeem(id, 1), "VersionMismatch");
    assert.equal((await registry.getAsset(id)).version, 3n);
  });

  it("preserves redeemed allocations and keeps other allocations independent", async () => {
    await issue();
    await registry.issue(otherId, bob.address, metadata);
    await event(registry.connect(alice).redeem(id, 1), "Redeemed", [id, alice.address, 2n]);
    await rejects(registry.connect(alice).transfer(id, bob.address, 2), "AlreadyRedeemed");
    await rejects(registry.connect(alice).redeem(id, 2), "AlreadyRedeemed");
    const redeemed = await registry.getAsset(id);
    assert.equal(redeemed.owner, alice.address);
    assert.equal(redeemed.status, 1n);
    assert.equal(redeemed.version, 2n);
    assert.equal((await registry.getAsset(otherId)).status, 0n);
    assert.equal(await registry.assetCount(), 2n);
    assert.equal(await registry.assetIdAt(1), otherId);
  });
});
