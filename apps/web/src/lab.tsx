import React, { useState } from "react";
import {
  Download,
  FileSignature,
  GitCompareArrows,
  ScanSearch,
  Send,
  ShieldOff,
  Upload,
} from "lucide-react";
import { Transaction, getAddress } from "ethers";
import {
  errorMessage,
  inspectEnvelope,
  prepareTransfers,
  protocolRejection,
  registryInterface,
  submitExact,
} from "@computepass/client";
import type { Envelope, SourceRead } from "@computepass/client";
import { DataList, Empty, short } from "./allocations";
import {
  Outcome,
  RecipientField,
  Who,
  stateText,
  useAccounts,
  validAddress,
  type Account,
} from "./operations";
import type { Registry } from "./registry";

type Result = {
  id: number;
  status: "SUCCESS" | "REJECTED" | "FAILED";
  title: string;
  rows: [string, React.ReactNode][];
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Lab state survives navigation inside the console (T7 needs a visit to another
// page between signing and submitting) but is never written to storage.
const memory = new Map<string, unknown>();
function useKept<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() =>
    memory.has(key) ? (memory.get(key) as T) : initial,
  );
  const set = (next: T | ((prev: T) => T)) =>
    setValue((prev) => {
      const v =
        typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      memory.set(key, v);
      return v;
    });
  return [value, set] as const;
}

function UuidField({
  r,
  value,
  change,
  id,
}: {
  r: Registry;
  value: string;
  change: (v: string) => void;
  id: string;
}) {
  return (
    <label>
      Allocation UUID
      <input
        className="mono"
        list={id}
        value={value}
        placeholder="Paste a UUID"
        onChange={(e) => change(e.target.value.trim())}
      />
      <datalist id={id}>
        {r.data.assets.map((a) => (
          <option key={a.uuid} value={a.uuid}>
            {a.name}
          </option>
        ))}
      </datalist>
    </label>
  );
}

function IndependentRead({ r, accounts }: { r: Registry; accounts: Account[] }) {
  const [uuid, setUuid] = useState("");
  const [source, setSource] = useState(1);
  const [read, setRead] = useState<SourceRead>();
  const [error, fail] = useState("");
  const [busy, working] = useState(false);
  async function run() {
    if (!r.connection) return;
    working(true);
    fail("");
    setRead(undefined);
    try {
      setRead(await r.connection.client.readFrom(source, uuid));
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      working(false);
    }
  }
  return (
    <section className="panel" aria-labelledby="lab-read">
      <div className="panel-head">
        <h2 id="lab-read">
          <ScanSearch />
          Independent ownership read
        </h2>
        <span className="subtle">T2 · T10</span>
      </div>
      <div className="form-body">
        <p>
          Reads one allocation directly from the selected RPC source at its
          latest block. It does not use the console's cached registry state.
        </p>
        <div className="form-grid">
          <UuidField r={r} value={uuid} change={setUuid} id="read-uuids" />
          <label>
            Source
            <select
              value={source}
              onChange={(e) => setSource(Number(e.target.value))}
            >
              {r.connection?.endpoints.map((url, i) => (
                <option key={url + i} value={i}>
                  {["Primary", "Secondary"][i]} · {url}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div>
          <button
            className="primary"
            disabled={!uuid || busy}
            onClick={() => void run()}
          >
            <ScanSearch size={16} />
            {busy ? "Reading…" : "Read current owner"}
          </button>
        </div>
        {error && (
          <Outcome status="FAILED" title="Read failed" rows={[["Details", error]]} />
        )}
        {read && (
          <Outcome
            status="SUCCESS"
            title={"Owner read from " + read.source}
            rows={[
              ["Owner", <Who accounts={accounts} address={read.asset.owner} />],
              ["Status", read.asset.status],
              ["Version", read.asset.version],
              ["UUID", <code>{read.asset.uuid}</code>],
              ["Source", read.source + " · " + read.url],
              ["Registry", <code>{read.registry}</code>],
              ["Block", read.blockNumber],
              ["Block hash", <code>{read.blockHash}</code>],
            ]}
          />
        )}
      </div>
    </section>
  );
}

function decode(tx: Transaction) {
  const call = registryInterface.parseTransaction(tx);
  return {
    recipient: getAddress(call!.args.recipient as string),
    version: Number(call!.args.expectedVersion),
  };
}
function tampered(tx: Transaction) {
  const copy = Transaction.from(tx.unsignedSerialized);
  const data = copy.data;
  copy.data = data.slice(0, -2) + (data.endsWith("00") ? "01" : "00");
  copy.signature = tx.signature;
  return copy.from;
}

function SignedAuthorization({
  r,
  accounts,
  wallet,
}: {
  r: Registry;
  accounts: Account[];
  wallet: () => void;
}) {
  const c = r.connection!;
  const scope = c.chainId + "." + c.address + ".";
  const [uuid, setUuid] = useKept(scope + "uuid", "");
  const [first, setFirst] = useKept(scope + "first", "");
  const [second, setSecond] = useKept(scope + "second", "");
  const [envelope, setEnvelope] = useKept<Envelope | undefined>(
    scope + "envelope",
    undefined,
  );
  const [results, setResults] = useKept<Result[]>(scope + "results", []);
  const [error, fail] = useState("");
  const [busy, working] = useState("");
  // The envelope lives only in this page; download it to keep the exact signed bytes.
  const keep = (next?: Envelope) => {
    setEnvelope(next);
    if (!next) setResults([]);
  };
  let txs: Transaction[] = [];
  let envelopeError = "";
  try {
    if (envelope) txs = inspectEnvelope(envelope, c);
  } catch (e) {
    envelopeError = errorMessage(e);
  }
  const report = (result: Omit<Result, "id">) =>
    setResults((list) => [{ ...result, id: Date.now() + Math.random() }, ...list]);
  async function task(label: string, fn: () => Promise<void>) {
    working(label);
    fail("");
    try {
      await fn();
    } catch (e) {
      report({ status: "FAILED", title: label + " failed", rows: [["Details", errorMessage(e)]] });
    } finally {
      working("");
      void r.refresh();
    }
  }
  const keyHolder = r.session?.holder === "keystore";
  async function sign(pair: boolean) {
    if (!r.session || !keyHolder) return;
    const recipients = pair ? [first, second] : [first];
    if (!recipients.every(validAddress)) {
      fail("Enter valid recipient wallet addresses.");
      return;
    }
    await task(pair ? "Signing the conflicting pair" : "Signing the transfer", async () => {
      const asset = await c.client.asset(uuid);
      const provider = await c.client.read(async (p) => p);
      const next = await prepareTransfers({
        signer: r.session!.signer,
        provider,
        chainId: c.chainId,
        address: c.address,
        uuid,
        version: asset.version,
        recipients: recipients.map((x) => x.trim()),
      });
      keep(next);
      report({
        status: "SUCCESS",
        title: (pair ? "Two competing transfers" : "Transfer") + " signed offline",
        rows: [
          ["Signer", <Who accounts={accounts} address={r.session!.address} />],
          ["Allocation", <code>{uuid}</code>],
          ["Expected version", asset.version],
          ["Broadcast", "Nothing has been sent yet"],
        ],
      });
    });
  }
  async function receipt(hashes: string[]) {
    for (let i = 0; i < 90; i++) {
      const found = (
        await Promise.all(
          hashes.map((h) => c.client.read((p) => p.getTransactionReceipt(h))),
        )
      ).filter(Boolean);
      if (found.length) return found;
      await sleep(2000);
    }
    throw Error("Inclusion was not observed. Check the recorded hashes before retrying.");
  }
  async function unsigned() {
    await task("Unsigned submission", async () => {
      const provider = await c.client.read(async (p) => p);
      let reason = "";
      try {
        await provider.send("eth_sendRawTransaction", [txs[0].unsignedSerialized]);
      } catch (e) {
        const err = e as { error?: { message?: string }; info?: { error?: { message?: string } }; message?: string };
        reason = err.error?.message ?? err.info?.error?.message ?? err.message ?? "Rejected";
      }
      const asset = await c.client.asset(envelope!.uuid);
      report({
        status: reason ? "REJECTED" : "FAILED",
        title: reason
          ? "Node refused the transfer without a signature"
          : "An unsigned transaction was accepted",
        rows: [
          ["Submitted", "The same transfer fields with the signature (r, s, v) removed"],
          ["Node response", <code>{reason || "accepted"}</code>],
          [
            "Meaning",
            "Without a signature no sender can be recovered, so the network cannot attribute the transfer to the owner.",
          ],
          ["Owner after", <Who accounts={accounts} address={asset.owner} />],
          ["State after", stateText(asset)],
        ],
      });
    });
  }
  async function submit(index: number) {
    const label = ["Primary", "Secondary"][index];
    await task("Submission via " + label, async () => {
      const tx = txs[0];
      const provider = await c.client.check(c.client.endpoints[index]);
      const sent = await submitExact(provider, tx);
      const [rec] = await receipt([tx.hash!]);
      const history = await c.client.history(envelope!.uuid);
      const executions = history.filter(
        (e) => e.operation === "TRANSFER" && e.hash === tx.hash,
      ).length;
      const asset = await c.client.asset(envelope!.uuid);
      const replay = sent.outcome !== "accepted";
      report({
        status: replay ? "REJECTED" : rec!.status === 1 ? "SUCCESS" : "FAILED",
        title: replay
          ? "Replay refused: the signed transfer was already executed"
          : "Signed transfer executed via " + label,
        rows: [
          ["Source", label + " · " + c.client.endpoints[index].url],
          ["Node response", sent.outcome],
          ["Transaction", <code>{tx.hash}</code>],
          ["Account nonce", tx.nonce],
          ["Block", rec!.blockNumber],
          ["Executions of this transaction", executions],
          ["Owner now", <Who accounts={accounts} address={asset.owner} />],
          ["State now", stateText(asset)],
        ],
      });
    });
  }
  async function conflict() {
    await task("Conflicting submission", async () => {
      const providers = await Promise.all(
        c.client.endpoints.slice(0, 2).map((e) => c.client.check(e)),
      );
      const outcomes = await Promise.allSettled(
        txs.map((tx, i) => submitExact(providers[i], tx)),
      );
      const included = await receipt(txs.map((t) => t.hash!));
      const winner = included.find((x) => x!.status === 1);
      const asset = await c.client.asset(envelope!.uuid);
      const history = await c.client.history(envelope!.uuid);
      const transfers = history.filter(
        (e) => e.operation === "TRANSFER" && txs.some((t) => t.hash === e.hash),
      );
      report({
        status: winner && transfers.length === 1 ? "SUCCESS" : "FAILED",
        title: "Exactly one of two competing transfers executed",
        rows: [
          ...txs.flatMap((tx, i): [string, React.ReactNode][] => {
            const o = outcomes[i];
            return [
              [
                "Candidate " + (i + 1) + " → " + (accounts.find((a) => a.address === decode(tx).recipient)?.name ?? short(decode(tx).recipient)),
                <code>{tx.hash}</code>,
              ],
              [
                "Sent to " + c.client.endpoints[i].label,
                o.status === "fulfilled"
                  ? o.value.outcome
                  : protocolRejection(o.reason)
                    ? "already known or nonce consumed"
                    : errorMessage(o.reason),
              ],
            ];
          }),
          ["Shared nonce", txs[0].nonce],
          ["Shared expected version", envelope!.version],
          ["Included transaction", <code>{winner?.hash ?? "—"}</code>],
          ["Inclusion block", winner?.blockNumber ?? "—"],
          ["Transfer events", transfers.length],
          ["Single owner", <Who accounts={accounts} address={asset.owner} />],
        ],
      });
    });
  }
  function download() {
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "envelope-" + envelope!.uuid + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  async function load(file?: File) {
    if (!file) return;
    try {
      const next = JSON.parse(await file.text()) as Envelope;
      inspectEnvelope(next, c);
      keep(next);
      fail("");
    } catch (e) {
      fail("Envelope rejected: " + errorMessage(e));
    }
  }
  return (
    <section className="panel" aria-labelledby="lab-sign">
      <div className="panel-head">
        <h2 id="lab-sign">
          <FileSignature />
          Offline signature, replay and conflict
        </h2>
        <span className="subtle">T7 · T8 · T12 · T13</span>
      </div>
      <div className="form-body">
        {!keyHolder ? (
          <Empty title="Unlock a user-held keystore">
            Signing a transfer offline needs a key held by the user. Open the
            owner's keystore in Wallet.{" "}
            <button onClick={wallet}>Open wallet</button>
          </Empty>
        ) : (
          <>
            <p>
              Signer: <strong>{r.session!.name}</strong>. The transfer is signed
              in this tab with the decrypted keystore and is not broadcast until
              you choose a submission below.
            </p>
            <UuidField r={r} value={uuid} change={setUuid} id="sign-uuids" />
            <div className="form-grid">
              <RecipientField r={r} value={first} change={setFirst} label="Recipient" name="first" />
              <RecipientField
                r={r}
                value={second}
                change={setSecond}
                label="Competing recipient (conflict only)"
                name="second"
              />
            </div>
            <div className="action-row">
              <button
                className="primary"
                disabled={!uuid || !first || Boolean(busy)}
                onClick={() => void sign(false)}
              >
                <FileSignature size={16} />
                Sign transfer
              </button>
              <button
                disabled={!uuid || !first || !second || Boolean(busy)}
                onClick={() => void sign(true)}
              >
                <GitCompareArrows size={16} />
                Sign conflicting pair
              </button>
            </div>
          </>
        )}
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        {envelopeError && (
          <p className="alert" role="alert">
            {envelopeError}
          </p>
        )}
        {txs.length > 0 && (
          <div className="envelope" aria-label="Signed envelope">
            <h3>Signed envelope · {short(envelope!.uuid)}</h3>
            {txs.map((tx, i) => {
              const d = decode(tx);
              return (
                <DataList
                  key={tx.hash}
                  rows={[
                    ["Transaction " + (i + 1), <code>{tx.hash}</code>],
                    ["Transfer to", <Who accounts={accounts} address={d.recipient} />],
                    ["Expected version · nonce", d.version + " · " + tx.nonce],
                    [
                      "Signature r · s · v",
                      <code>
                        {tx.signature!.r} {tx.signature!.s} {tx.signature!.v}
                      </code>,
                    ],
                    ["Address recovered from signature", <Who accounts={accounts} address={tx.from!} />],
                    ["Recovered after changing one data byte", <code>{tampered(tx)}</code>],
                  ]}
                />
              );
            })}
            <div className="action-row">
              {txs.length === 1 ? (
                <>
                  <button disabled={Boolean(busy)} onClick={() => void unsigned()}>
                    <ShieldOff size={16} />
                    Submit without signature
                  </button>
                  <button
                    className="primary"
                    disabled={Boolean(busy)}
                    onClick={() => void submit(0)}
                  >
                    <Send size={16} />
                    Submit via Primary
                  </button>
                  <button disabled={Boolean(busy)} onClick={() => void submit(1)}>
                    <Send size={16} />
                    Submit via Secondary
                  </button>
                </>
              ) : (
                <button
                  className="primary"
                  disabled={Boolean(busy)}
                  onClick={() => void conflict()}
                >
                  <GitCompareArrows size={16} />
                  Send both to both operators
                </button>
              )}
              <button disabled={Boolean(busy)} onClick={download}>
                <Download size={16} />
                Download envelope
              </button>
              <button disabled={Boolean(busy)} onClick={() => keep(undefined)}>
                Clear
              </button>
            </div>
          </div>
        )}
        <label className="file-load">
          <Upload size={16} />
          Load a saved envelope
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => void load(e.target.files?.[0])}
          />
        </label>
        {busy && (
          <p className="loading-state" role="status">
            {busy}…
          </p>
        )}
        {results.map((x) => (
          <Outcome key={x.id} status={x.status} title={x.title} rows={x.rows} />
        ))}
      </div>
    </section>
  );
}

const guide: [string, string][] = [
  ["T1", "Issue allocation (as Issuer) → the new allocation page shows UUID, owner, Active, version 1."],
  ["T2 · T10", "Independent ownership read below, by pasted UUID, from Primary or Secondary."],
  ["T3 · T5 · T9", "Allocation page as the owner → Transfer or Redeem. History lists every event with transaction and log index."],
  ["T4 · T6", "Allocation page as a non-owner, or on a redeemed allocation → Attempt transfer / Attempt redemption."],
  ["T7", "Wallet shows where the key is held. Sign transfer, Submit without signature, Attempt transfer as another keystore, then Submit via Primary."],
  ["T8", "Submit the same envelope again via Secondary: same hash, one execution."],
  ["T11 · T14", "Network → Independent verification with the inclusion block."],
  ["T12", "Network → take Primary offline, transfer, restore Primary, verify."],
  ["T13", "Sign conflicting pair, then Send both to both operators."],
];

export function Lab({ r, wallet }: { r: Registry; wallet: () => void }) {
  const accounts = useAccounts(r);
  return (
    <div className="vstack lab">
      <section className="panel" aria-labelledby="lab-guide">
        <div className="panel-head">
          <h2 id="lab-guide">Where each acceptance test is performed</h2>
        </div>
        <DataList rows={guide} />
      </section>
      <IndependentRead r={r} accounts={accounts} />
      <SignedAuthorization r={r} accounts={accounts} wallet={wallet} />
    </div>
  );
}
