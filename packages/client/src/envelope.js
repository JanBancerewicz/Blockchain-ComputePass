import { Transaction, getAddress } from "ethers";
import {
  assertSigningAccount,
  encodeUuid,
  registryInterface,
} from "./index.js";
export async function prepareTransfers({
  signer,
  provider,
  chainId,
  address,
  uuid,
  version,
  recipients,
}) {
  if (![31337, 11155111].includes(chainId))
    throw new Error("Unsupported chain.");
  if (
    ![1, 2].includes(recipients.length) ||
    new Set(recipients.map(getAddress)).size !== recipients.length
  )
    throw new Error("Specify one or two distinct recipients.");
  const from = await signer.getAddress();
  assertSigningAccount(chainId, from);
  const nonce = await provider.getTransactionCount(from, "pending");
  const fees = await provider.getFeeData();
  if (fees.maxFeePerGas == null || fees.maxPriorityFeePerGas == null)
    throw new Error("The endpoint did not return EIP-1559 fee estimates.");
  const raw = [];
  for (const recipient of recipients) {
    const data = registryInterface.encodeFunctionData("transfer", [
      encodeUuid(uuid),
      getAddress(recipient),
      version,
    ]);
    const gasLimit = await provider.estimateGas({ from, to: address, data });
    raw.push(
      await signer.signTransaction({
        type: 2,
        chainId,
        nonce,
        to: address,
        data,
        gasLimit: (gasLimit * 12n) / 10n,
        maxFeePerGas: fees.maxFeePerGas,
        maxPriorityFeePerGas: fees.maxPriorityFeePerGas,
      }),
    );
  }
  return { uuid, version: Number(version), raw };
}

export function inspectEnvelope(envelope, { address, chainId }) {
  if (![1, 2].includes(envelope.raw?.length))
    throw new Error("Expected one transfer or a competing pair.");
  const txs = envelope.raw.map((raw) => Transaction.from(raw));
  const recipients = [];
  for (const tx of txs) {
    if (
      !tx.isSigned() ||
      tx.chainId !== BigInt(chainId) ||
      tx.to !== getAddress(address) ||
      tx.value !== 0n
    )
      throw new Error(
        "Signed transfer does not match the deployment or chain.",
      );
    assertSigningAccount(chainId, tx.from);
    const call = registryInterface.parseTransaction(tx);
    if (
      call?.name !== "transfer" ||
      call.args.id !== encodeUuid(envelope.uuid) ||
      call.args.expectedVersion !== BigInt(envelope.version)
    )
      throw new Error(
        "Signed transaction does not match the allocation and version.",
      );
    if (tx.from !== txs[0].from || tx.nonce !== txs[0].nonce)
      throw new Error(
        "Competing operations must share the sender and account nonce.",
      );
    recipients.push(call.args.recipient);
  }
  if (new Set(recipients).size !== recipients.length)
    throw new Error("Competing transfers must have distinct recipients.");
  return txs;
}
export function protocolRejection(error) {
  const message = String(
    error?.error?.message ??
      error?.info?.error?.message ??
      error?.message ??
      "",
  );
  return /nonce too low|already known|already imported|already processed|replacement transaction underpriced|nonce has already been used|known transaction|incorrect nonce|nonce provided/i.test(
    message,
  );
}
export async function submitExact(provider, tx) {
  try {
    const hash = await provider.send("eth_sendRawTransaction", [tx.serialized]);
    if (hash !== tx.hash)
      throw new Error("RPC returned an unexpected transaction hash.");
    return { hash, outcome: "accepted" };
  } catch (error) {
    if (protocolRejection(error))
      return { hash: tx.hash, outcome: "already known or nonce consumed" };
    throw error;
  }
}
export function negativeCall(operation, uuid, version, recipient) {
  const id = encodeUuid(uuid);
  if (operation === "transfer")
    return registryInterface.encodeFunctionData(operation, [
      id,
      getAddress(recipient),
      version,
    ]);
  if (operation === "redeem")
    return registryInterface.encodeFunctionData(operation, [id, version]);
  throw new Error("Choose transfer or redeem.");
}
