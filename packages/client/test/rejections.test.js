import test from "node:test";
import assert from "node:assert/strict";
import { negativeCall } from "../bin/rejections.js";
import { registryInterface } from "../src/index.js";

test("negative demo encodes a version-bound transfer or redemption and refuses other calls", () => {
  const uuid = "175a7cd3-b439-4c48-811e-c939326a9916";
  const recipient = "0x0000000000000000000000000000000000000001";
  const transfer = registryInterface.parseTransaction({
    data: negativeCall("transfer", uuid, 2, recipient),
  });
  assert.equal(transfer.args.expectedVersion, 2n);
  assert.equal(transfer.args.recipient, recipient);
  assert.equal(
    registryInterface.parseTransaction({
      data: negativeCall("redeem", uuid, 3),
    }).name,
    "redeem",
  );
  assert.throws(() => negativeCall("issue", uuid, 1, recipient));
});
