// The participant runs this on their own device to demonstrate a contract rejection.
import { readFile } from "node:fs/promises";
import { Transaction, Wallet } from "ethers";
import { assertSigningAccount, registryInterface } from "../src/index.js";
import { context, inputPath, print, run } from "./context.js";
import { negativeCall } from "./rejections.js";

run(async () => {
  const [operation, uuid, recipient] = process.argv.slice(2);
  const { WALLET_KEYSTORE, WALLET_PASSWORD_FILE } = process.env;
  if (!WALLET_KEYSTORE || !WALLET_PASSWORD_FILE)
    throw new Error("Set the signing user’s keystore and local password file.");
  const client = await context();
  const provider = await client.read((p) => p);
  const wallet = (
    await Wallet.fromEncryptedJson(
      await readFile(inputPath(WALLET_KEYSTORE), "utf8"),
      (await readFile(inputPath(WALLET_PASSWORD_FILE), "utf8")).replace(
        /\r?\n$/,
        "",
      ),
    )
  ).connect(provider);
  assertSigningAccount(client.chainId, wallet.address);
  const before = await client.asset(uuid);
  const expected =
    before.owner !== wallet.address
      ? "OwnerOnly"
      : before.status === "REDEEMED"
        ? "AlreadyRedeemed"
        : undefined;
  if (!expected)
    throw new Error(
      "Choose a non-owner or an already redeemed allocation for this negative test.",
    );
  const call = {
    to: client.address,
    data: negativeCall(operation, uuid, before.version, recipient),
    chainId: client.chainId,
  };
  try {
    await provider.call({ ...call, from: wallet.address });
    throw new Error("Preflight unexpectedly succeeded.");
  } catch (error) {
    if (
      !error.data ||
      registryInterface.parseError(error.data)?.name !== expected
    )
      throw error;
  }
  // An explicit limit allows the negative test to reach block execution on Sepolia.
  const signed = await wallet.signTransaction(await wallet.populateTransaction({ ...call, gasLimit: 120000 }));
  const hash = Transaction.from(signed).hash;
  let receipt;
  try {
    const submitted = await provider.broadcastTransaction(signed);
    receipt = await submitted.wait();
  } catch (error) {
    // Hardhat can mine a reverting transaction and report the revert at submission.
    receipt = error.receipt || await provider.getTransactionReceipt(hash);
    if (!receipt || receipt.hash !== hash) throw error;
  }
  if (receipt.status !== 0)
    throw new Error("The operation unexpectedly succeeded.");
  const after = await client.asset(uuid);
  if (JSON.stringify(before) !== JSON.stringify(after))
    throw new Error("Allocation changed during the negative test.");
  print({
    status: "REJECTED",
    reason: expected,
    uuid,
    signer: wallet.address,
    hash,
    blockNumber: receipt.blockNumber,
    owner: after.owner,
    state: after.status,
  });
});
