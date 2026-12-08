import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  CircleCheck,
  Cpu,
  History,
  Clock,
  Info,
  Plus,
  ShieldX,
  TicketCheck,
  Wallet,
} from "lucide-react";
import { getAddress, ZeroAddress } from "ethers";
import { errorMessage } from "@computepass/client";
import type {
  Asset,
  Metadata,
  Rejection,
  TransactionState,
} from "@computepass/client";
import {
  DataList,
  Empty,
  Receipt,
  Status,
  date,
  hours,
  number,
  same,
} from "./allocations";
import { Hash, Ledger, Modal } from "./ledger";
import {
  Outcome,
  RejectionView,
  Who,
  stateText,
  useAccounts,
} from "./outcome";
export {
  Outcome,
  RejectionView,
  Who,
  stateText,
  nameOf,
  useAccounts,
} from "./outcome";
export type { Account } from "./outcome";
import { netName, type Registry } from "./registry";

type Draft =
  | { kind: "issue"; uuid: string; recipient: string; metadata: Metadata }
  | { kind: "transfer" | "redeem"; asset: Asset };
type OpenDraft = (draft: Draft) => void;
export function validAddress(value: string) {
  try {
    return getAddress(value.trim()) !== ZeroAddress;
  } catch {
    return false;
  }
}
export function RecipientField({
  r,
  value,
  change,
  disabled = false,
  label = "Recipient wallet",
  name = "recipient",
}: {
  r: Registry;
  value: string;
  change: (address: string) => void;
  disabled?: boolean;
  label?: string;
  name?: string;
}) {
  const accounts = useAccounts(r).filter((a) => a.name !== "Issuer");
  return (
    <div>
      <label>
        {label}
        <input
          className="mono"
          name={name}
          required
          placeholder="0x…"
          value={value}
          disabled={disabled}
          onChange={(event) => change(event.target.value)}
        />
      </label>
      {accounts.length > 0 && (
        <div className="local-recipients">
          <span>Known accounts</span>
          {accounts.map((account) => (
            <button
              type="button"
              key={account.address + account.name}
              disabled={disabled}
              aria-label={"Use " + account.name}
              onClick={() => change(account.address)}
            >
              {account.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Issue({
  r,
  open,
  wallet,
}: {
  r: Registry;
  open: OpenDraft;
  wallet: () => void;
}) {
  const [error, fail] = useState("");
  const [recipient, setRecipient] = useState("");
  const [preview, setPreview] = useState({
    gpu: "NVIDIA A100",
    count: 1,
    minutes: 60,
    cluster: "",
  });
  function updatePreview(event: React.FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    setPreview({
      gpu: String(data.get("gpuModel") || ""),
      count: Number(data.get("gpuCount")),
      minutes: Number(data.get("durationMinutes")),
      cluster: String(data.get("cluster") || ""),
    });
  }
  if (!r.ready || !same(r.session?.address, r.data.issuer))
    return (
      <section className="panel">
        <Empty title="Issuer authorization required">
          Connect the registry issuer to create an allocation.{" "}
          <button onClick={wallet}>Choose wallet</button>
        </Empty>
      </section>
    );
  function review(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    fail("");
    const values = new FormData(e.currentTarget);
    const field = (name: string) => String(values.get(name) ?? "").trim();
    const recipient = field("recipient");
    if (!validAddress(recipient)) {
      fail("Enter a valid, nonzero recipient wallet address.");
      return;
    }
    const meta = {
      name: field("name"),
      gpuModel: field("gpuModel"),
      gpuCount: Number(field("gpuCount")),
      durationMinutes: Number(field("durationMinutes")),
      cluster: field("cluster"),
      description: field("description"),
    };
    const limits = { name: 96, gpuModel: 64, cluster: 96, description: 512 };
    for (const [k, v] of Object.entries(limits)) {
      const key = k as keyof typeof limits;
      if (
        (!meta[key] && key !== "description") ||
        new TextEncoder().encode(meta[key]).length > v
      ) {
        fail("Check the allocation fields and their UTF-8 byte limits.");
        return;
      }
    }
    open({
      kind: "issue",
      uuid: crypto.randomUUID(),
      recipient: getAddress(recipient),
      metadata: meta,
    });
  }
  return (
    <div className="issuance">
      <form
        className="panel issue-form"
        onSubmit={review}
        onChange={updatePreview}
      >
        <div className="panel-head">
          <h2>
            <Cpu />
            Allocation specification
          </h2>
        </div>
        <div className="form-body">
          <fieldset>
            <legend>Allocation and owner</legend>
            <label>
              Allocation name
              <input
                name="name"
                required
                maxLength={96}
                placeholder="e.g. Model training window"
              />
            </label>
            <RecipientField r={r} value={recipient} change={setRecipient} />
          </fieldset>
          <fieldset>
            <legend>Compute resources</legend>
            <div className="form-grid">
              <label>
                GPU model
                <input
                  name="gpuModel"
                  required
                  defaultValue="NVIDIA A100"
                  maxLength={64}
                  list="gpu-models"
                />
                <datalist id="gpu-models">
                  {["NVIDIA A100", "NVIDIA H100", "NVIDIA L40S"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </datalist>
              </label>
              <label>
                GPU count
                <input
                  type="number"
                  step="1"
                  min="1"
                  max="65535"
                  name="gpuCount"
                  required
                  defaultValue={1}
                />
              </label>
              <label>
                Duration (minutes)
                <input
                  type="number"
                  step="1"
                  min="1"
                  max="4294967295"
                  name="durationMinutes"
                  required
                  defaultValue={60}
                />
              </label>
              <label>
                Cluster
                <input
                  name="cluster"
                  required
                  maxLength={96}
                  placeholder="Resource pool name"
                />
              </label>
            </div>
            <label>
              Description (optional)
              <textarea name="description" rows={3} maxLength={512} />
            </label>
          </fieldset>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <div>
            <button className="primary" type="submit">
              <Plus size={16} />
              Issue allocation
            </button>
          </div>
        </div>
      </form>
      <section className="preview" aria-label="Allocation preview">
        <h2>Allocation preview</h2>
        <p className="preview-value">
          {preview.count > 0 && preview.minutes > 0
            ? number((preview.count * preview.minutes) / 60)
            : "—"}{" "}
          <span>GPU-hours</span>
        </p>
        <DataList
          rows={[
            [
              "Hardware",
              preview.gpu && preview.count > 0
                ? preview.count + " × " + preview.gpu
                : "—",
            ],
            [
              "Duration",
              preview.minutes > 0 ? preview.minutes + " minutes" : "—",
            ],
            ["Pool", preview.cluster || "—"],
            ["Recipient", <code>{recipient || "Choose a wallet"}</code>],
            ["Network", netName(r.connection!.chainId)],
          ]}
        />
        <p className="preview-note">
          Review these details before authorizing issuance in your wallet.
        </p>
      </section>
    </div>
  );
}
export function Details({
  asset: a,
  r,
  open,
}: {
  asset: Asset;
  r: Registry;
  open: OpenDraft;
}) {
  const owner = same(r.session?.address, a.owner),
    permitted = owner && a.status === "ACTIVE" && r.ready;
  const [attempt, setAttempt] = useState<"transfer" | "redeem">();
  const accounts = useAccounts(r);
  return (
    <div className="detail-layout">
      <a href="#allocations" className="text-link">
        <ChevronLeft size={15} />
        My allocations
      </a>
      <section className="panel">
        <div className="panel-head">
          <h2>
            <TicketCheck />
            Allocation details
          </h2>
          <Status status={a.status} />
        </div>
        <div className="resource-spec">
          <div>
            <small>Accelerator</small>
            <strong>
              {a.gpuCount} × {a.gpuModel}
            </strong>
          </div>
          <div>
            <small>Duration</small>
            <strong>{number(a.durationMinutes / 60)} h</strong>
          </div>
          <div>
            <small>Compute capacity</small>
            <strong>{number(hours(a))} GPU-hours</strong>
          </div>
        </div>
        <DataList
          rows={[
            ["Unique identifier", <code>{a.uuid}</code>],
            [
              "Current owner",
              <Who accounts={accounts} address={a.owner} />,
            ],
            ["Cluster", a.cluster],
            ["Created", date(a.createdAt)],
            ["Status", a.status],
            ["State version", a.version],
            ["Description", a.description || "No description provided"],
          ]}
        />
        {permitted ? (
          <div className="action-strip">
            <button onClick={() => open({ kind: "transfer", asset: a })}>
              <ArrowLeftRight size={16} />
              Transfer allocation
            </button>
            <button
              className="primary"
              onClick={() => open({ kind: "redeem", asset: a })}
            >
              <Check size={16} />
              Redeem allocation
            </button>
          </div>
        ) : (
          <>
            <p className="panel-note">
              {a.status === "REDEEMED"
                ? "Redemption is permanent. This allocation is closed."
                : "Only the current owner can transfer or redeem this allocation."}
            </p>
            {r.session && r.ready && (
              <div className="action-strip attempt-strip">
                <span>
                  Test the rule as <strong>{r.session.name}</strong>:
                </span>
                <button onClick={() => setAttempt("transfer")}>
                  <ShieldX size={16} />
                  Attempt transfer
                </button>
                <button onClick={() => setAttempt("redeem")}>
                  <ShieldX size={16} />
                  Attempt redemption
                </button>
              </div>
            )}
          </>
        )}
      </section>
      {attempt && (
        <AttemptDialog
          r={r}
          asset={a}
          operation={attempt}
          close={() => setAttempt(undefined)}
        />
      )}
      <Receipt asset={a} />
      <section className="panel">
        <div className="panel-head">
          <h2>
            <History />
            Allocation history
          </h2>
          <span className="subtle">Oldest first</span>
        </div>
        <Ledger
          events={r.data.events.filter((e) => e.uuid === a.uuid)}
          assets={[a]}
          accounts={accounts}
          chainId={r.connection?.chainId}
          ascending
        />
      </section>
    </div>
  );
}
type Tracked = {
  hash: string;
  uuid: string;
  status: TransactionState["status"];
  blockNumber?: number;
};
export function useOperations(r: Registry) {
  const [draft, setDraft] = useState<Draft>(),
    [tracked, track] = useState<Tracked>(),
    [error, fail] = useState(""),
    [busy, working] = useState(false);
  const guard = useRef(false),
    { connection, refresh } = r;
  const sessionAddress = r.session?.address;
  const storageKey =
    connection &&
    "computepass.transaction." + connection.chainId + "." + connection.address;
  useEffect(() => {
    if (!storageKey || !connection) return;
    let current = true;
    try {
      const last = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      if (
        last &&
        /^0x[\da-f]{64}$/i.test(last.hash) &&
        typeof last.uuid === "string"
      )
        // Restore only a transaction this chain still knows; a restarted local chain forgets it.
        void connection.client
          .transaction(last.hash)
          .then((state) => {
            if (!current) return;
            if (state.status === "pending" && last.status !== "pending")
              sessionStorage.removeItem(storageKey);
            else track({ ...last, ...state });
          })
          .catch(() => undefined);
    } catch {
      /* Session storage may be unavailable in private browsing. */
    }
    return () => {
      current = false;
    };
  }, [storageKey, connection]);
  useEffect(() => {
    setDraft(undefined);
    fail("");
  }, [sessionAddress]);
  const hash = tracked?.hash,
    uuid = tracked?.uuid,
    status = tracked?.status;
  useEffect(() => {
    if (
      !connection ||
      !hash ||
      !uuid ||
      status === "finalized" ||
      status === "failed"
    )
      return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const state = await connection!.client.transaction(hash!);
        if (!active) return;
        const next = { ...state, hash: hash!, uuid: uuid! };
        if (storageKey) {
          try {
            sessionStorage.setItem(storageKey, JSON.stringify(next));
          } catch {
            /* Optional recovery. */
          }
        }
        if (state.status !== "pending" && status === "pending") {
          await refresh();
          if (!active) return;
        }
        if (
          state.status !== "pending" &&
          state.status !== "failed" &&
          status === "pending"
        )
          location.hash = "allocation/" + uuid;

        track(next);
        if (state.status === "finalized" || state.status === "failed") return;
      } catch (e) {
        if (active) fail(errorMessage(e));
      }
      if (active) timer = setTimeout(check, 2500);
    }
    void check();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [connection, hash, uuid, status, refresh, storageKey]);
  function open(d: Draft) {
    if (!guard.current && status !== "pending") {
      fail("");
      setDraft(d);
    }
  }
  async function submit(recipient: string) {
    if (guard.current || !draft || !connection || !r.session || !r.ready)
      return;
    const signer = r.session.signer,
      c = connection.client,
      d = draft;
    if (
      d.kind === "transfer" &&
      (!validAddress(recipient) || same(recipient.trim(), d.asset.owner))
    ) {
      fail("Enter a valid recipient different from the current owner.");
      return;
    }
    guard.current = true;
    working(true);
    fail("");
    try {
      const tx =
        d.kind === "issue"
          ? await c.issue(signer, d.uuid, d.recipient, d.metadata)
          : d.kind === "transfer"
            ? await c.transfer(
                signer,
                d.asset.uuid,
                recipient.trim(),
                d.asset.version,
              )
            : await c.redeem(signer, d.asset.uuid, d.asset.version);
      const next: Tracked = {
        hash: tx.hash,
        uuid: d.kind === "issue" ? d.uuid : d.asset.uuid,
        status: "pending",
      };
      if (storageKey) {
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          /* Optional recovery. */
        }
      }
      track(next);
      setDraft(undefined);
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      guard.current = false;
      working(false);
    }
  }
  return {
    draft,
    tracked,
    error,
    busy,
    open,
    submit,
    close: () => {
      setDraft(undefined);
      fail("");
    },
  };
}
export function Confirmation({
  r,
  op,
}: {
  r: Registry;
  op: ReturnType<typeof useOperations>;
}) {
  const d = op.draft,
    [recipient, to] = useState("");
  if (!d || !r.connection || !r.session) return null;
  const title =
    d.kind === "issue"
      ? "Confirm issuance"
      : d.kind === "redeem"
        ? "Confirm redemption"
        : "Confirm transfer";
  const name = d.kind === "issue" ? d.metadata.name : d.asset.name;
  return (
    <Modal title={title} close={op.close} locked={op.busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void op.submit(recipient);
        }}
      >
        <div className="dialog-body">
          <h3>{name}</h3>
          <p className={d.kind === "redeem" ? "irreversible" : undefined}>
            {d.kind === "redeem"
              ? "Redemption is irreversible. It closes the allocation permanently and preserves its recorded owner."
              : d.kind === "transfer"
                ? "The recipient will become the sole owner when the transfer is confirmed."
                : "Create a single-use allocation and record the recipient as its owner."}
          </p>
          <DataList
            rows={[
              [
                d.kind === "issue" ? "Signing issuer" : "Current owner",
                <code>{r.session.address}</code>,
              ],
              ["Network", netName(r.connection.chainId)],
              ...(d.kind === "issue"
                ? ([
                    ["Recipient", <code>{d.recipient}</code>],
                    [
                      "GPU resources",
                      d.metadata.gpuCount +
                        " × " +
                        d.metadata.gpuModel +
                        " · " +
                        d.metadata.durationMinutes +
                        " minutes",
                    ],
                  ] as [string, React.ReactNode][])
                : []),
            ]}
          />
          {d.kind === "transfer" && (
            <RecipientField
              r={r}
              value={recipient}
              change={to}
              disabled={op.busy}
            />
          )}
          {op.error && (
            <p role="alert" className="alert">
              {op.error}
            </p>
          )}
        </div>
        <div className="dialog-footer">
          <button type="button" onClick={op.close} disabled={op.busy}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={op.busy || !r.ready}
            type="submit"
          >
            <Wallet size={16} />
            {op.busy ? "Authorizing…" : title}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function TxNotice({
  op,
  chainId,
}: {
  op: ReturnType<typeof useOperations>;
  chainId?: number;
}) {
  const tx = op.tracked;
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (tx?.status === "pending") notice.current?.scrollIntoView({block:"nearest"});
  }, [tx?.hash, tx?.status]);
  if (!tx) return null;
  return (
    <div ref={notice} className={"tx-notice " + tx.status} role="status">
      {tx.status === "failed" ? (
        <Info size={18} />
      ) : tx.status === "pending" ? (
        <Clock size={18} />
      ) : (
        <CircleCheck size={18} />
      )}
      <div>
        <strong>Transaction {tx.status}</strong>
        <small>
          {tx.status === "pending"
            ? "Awaiting an execution receipt."
            : tx.blockNumber !== undefined
              ? "Included in block " + tx.blockNumber
              : ""}
        </small>
        <Hash value={tx.hash} chainId={chainId} />
        {op.error && !op.draft && <small>{op.error}</small>}
      </div>
      {tx.status !== "pending" && tx.status !== "failed" && (
        <a
          aria-label="View affected allocation"
          href={"#allocation/" + tx.uuid}
        >
          <ArrowUpRight size={18} />
        </a>
      )}
    </div>
  );
}
function AttemptDialog({
  r,
  asset,
  operation,
  close,
}: {
  r: Registry;
  asset: Asset;
  operation: "transfer" | "redeem";
  close: () => void;
}) {
  const accounts = useAccounts(r);
  const [recipient, to] = useState(r.session?.address ?? "");
  const [result, setResult] = useState<Rejection>();
  const [error, fail] = useState("");
  const [busy, working] = useState(false);
  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!r.session || !r.connection) return;
    if (operation === "transfer" && !validAddress(recipient)) {
      fail("Enter a valid recipient wallet address.");
      return;
    }
    working(true);
    fail("");
    try {
      setResult(
        await r.connection.client.attempt(
          r.session.signer,
          operation,
          asset.uuid,
          operation === "transfer" ? recipient.trim() : undefined,
        ),
      );
      await r.refresh();
    } catch (err) {
      fail(errorMessage(err));
    } finally {
      working(false);
    }
  }
  return (
    <Modal
      title={operation === "transfer" ? "Attempt transfer" : "Attempt redemption"}
      close={close}
      locked={busy}
    >
      <form onSubmit={(e) => void run(e)}>
        <div className="dialog-body">
          <h3>{asset.name}</h3>
          <p>
            Sends a real, signed transaction from{" "}
            <strong>{r.session?.name}</strong>. The contract checks the owner
            and status on chain and must refuse it. Nothing in the console
            blocks the request.
          </p>
          <DataList
            rows={[
              ["Allocation", <code>{asset.uuid}</code>],
              ["Current owner", <Who accounts={accounts} address={asset.owner} />],
              ["Current state", stateText(asset)],
              ["Signer", <Who accounts={accounts} address={r.session?.address ?? ""} />],
            ]}
          />
          {operation === "transfer" && !result && (
            <RecipientField r={r} value={recipient} change={to} disabled={busy} />
          )}
          {result && <RejectionView result={result} accounts={accounts} />}
          {error && (
            <Outcome
              status="FAILED"
              title="The attempt could not be completed"
              rows={[["Details", error]]}
            />
          )}
        </div>
        <div className="dialog-footer">
          <button type="button" onClick={close} disabled={busy}>
            Close
          </button>
          {!result && (
            <button className="primary" type="submit" disabled={busy}>
              <ShieldX size={16} />
              {busy ? "Submitting…" : "Submit attempt"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
