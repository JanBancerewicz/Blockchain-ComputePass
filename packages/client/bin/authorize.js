import { readFile, writeFile } from "node:fs/promises";
import { Wallet } from "ethers";
import { context, inputPath, print, run } from "./context.js";
import { inspectEnvelope, prepareTransfers } from "./envelope.js";
run(async () => {
  const [file, uuid, version, ...recipients] = process.argv.slice(2);
  const { WALLET_KEYSTORE, WALLET_PASSWORD_FILE } = process.env;
  if (
    !file ||
    ![1, 2].includes(recipients.length) ||
    !WALLET_KEYSTORE ||
    !WALLET_PASSWORD_FILE
  )
    throw new Error(
      "Usage: authorize OUTPUT UUID VERSION RECIPIENT [OTHER_RECIPIENT]. Set WALLET_KEYSTORE and WALLET_PASSWORD_FILE on the signing user’s device.",
    );
  const client = await context();
  const signer = await Wallet.fromEncryptedJson(
    await readFile(inputPath(WALLET_KEYSTORE), "utf8"),
    (await readFile(inputPath(WALLET_PASSWORD_FILE), "utf8")).replace(
      /\r?\n$/,
      "",
    ),
  );
  const provider = await client.read(async (p) => p);
  const envelope = await prepareTransfers({
    signer,
    provider,
    chainId: client.chainId,
    address: client.address,
    uuid,
    version,
    recipients,
  });
  const transactions = inspectEnvelope(envelope, client);
  await writeFile(inputPath(file), JSON.stringify(envelope), {
    flag: "wx",
    mode: 0o600,
  });
  print({
    chainId: client.chainId,
    registry: client.address,
    signer: await signer.getAddress(),
    uuid,
    version,
    transactions: transactions.map((tx) => ({
      hash: tx.hash,
      nonce: tx.nonce,
    })),
    status: "SIGNED",
  });
});
