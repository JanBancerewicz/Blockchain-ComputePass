import test from "node:test";
import assert from "node:assert/strict";
import { Wallet } from "ethers";
import { prepareTransfers, inspectEnvelope } from "../bin/envelope.js";
import { registryInterface } from "../src/index.js";
const uuid = "00000000-0000-4000-8000-000000000001";
const address = "0x0000000000000000000000000000000000000001";
test("conflict candidates are independently signed before dispatch, against one registry, version and account nonce", async () => {
  const signer = Wallet.createRandom(),
    chainId = 11155111;
  const to = [Wallet.createRandom().address, Wallet.createRandom().address];
  const provider = {
    getTransactionCount: async () => 17,
    estimateGas: async () => 50000n,
    getFeeData: async () => ({
      maxFeePerGas: 2000000000n,
      maxPriorityFeePerGas: 1000000000n,
    }),
  };
  const envelope = await prepareTransfers({
    signer,
    provider,
    chainId,
    address,
    uuid,
    version: 3,
    recipients: to,
  });
  const txs = inspectEnvelope(envelope, { address, chainId });
  assert.equal(txs.length, 2);
  assert.notEqual(txs[0].hash, txs[1].hash);
  for (const [i, tx] of txs.entries()) {
    assert.equal(tx.from, signer.address);
    assert.equal(tx.nonce, 17);
    assert.equal(tx.chainId, 11155111n);
    assert.equal(tx.to, address);
    const decoded = registryInterface.parseTransaction(tx);
    assert.equal(decoded.args.recipient, to[i]);
    assert.equal(decoded.args.expectedVersion, 3n);
  }
  assert.throws(
    () => inspectEnvelope(envelope, { address, chainId: 31337 }),
    /chain|deployment/i,
  );
  assert.throws(
    () =>
      inspectEnvelope(
        { ...envelope, raw: [envelope.raw[0], envelope.raw[0]] },
        { address, chainId },
      ),
    /distinct/i,
  );
});
