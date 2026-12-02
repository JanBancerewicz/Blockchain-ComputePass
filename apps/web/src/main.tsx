import mark from "./mark.svg";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity as Pulse,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  ExternalLink,
  History,
  Layers3,
  LayoutDashboard,
  Menu,
  Network,
  Plus,
  Radio,
  Wallet,
} from "lucide-react";
import { Empty, Inventory, Summary, number, same } from "./allocations";
import { About, Activity, Diagnostics, Ledger, Modal } from "./ledger";
import {
  Confirmation,
  Details,
  Issue,
  TxNotice,
  useOperations,
} from "./operations";
import { netName, roles, useRegistry, type Registry } from "./registry";
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/500.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./style.css";

const nav = [
  { path: "overview", label: "Overview", icon: LayoutDashboard },
  { path: "allocations", label: "My allocations", icon: Layers3 },
  { path: "issue", label: "Issue allocation", icon: Plus },
  { path: "activity", label: "Activity", icon: History },
  { path: "network", label: "Network", icon: Network },
  { path: "about", label: "About", icon: CircleHelp },
];
const intros: Record<string, [string, string]> = {
  overview: [
    "Workspace overview",
    "Available compute rights across the registry.",
  ],
  allocations: [
    "My allocations",
    "Find and manage the compute rights held by your wallet.",
  ],
  issue: [
    "Issue allocation",
    "Assign a new GPU compute allocation to a wallet.",
  ],
  activity: [
    "Registry activity",
    "Explore the history of every allocation on this network.",
  ],
  network: [
    "Network & verification",
    "Inspect connectivity and independently verify registry state.",
  ],
  about: ["About the project", "GPU resource allocation on Ethereum."],
};
function getRoute() {
  return location.hash.slice(1).split("/");
}
function WalletDialog({ r, close }: { r: Registry; close: () => void }) {
  async function connect(name: string) {
    if (await r.connect(name)) close();
  }
  return (
    <Modal title="Wallet" close={close} locked={r.busy}>
      <div className="dialog-body">
        {r.session && (
          <div className="wallet-account">
            <Wallet />
            <div>
              <strong>{r.session.name}</strong>
              <code>{r.session.address}</code>
              <small>
                {r.balance
                  ? (Number(r.balance) > 0 && Number(r.balance) < 0.01
                      ? "<0.01"
                      : number(Number(r.balance))) + " test ETH"
                  : "Balance unavailable"}
              </small>
            </div>
          </div>
        )}
        <button
          className="wallet-option"
          onClick={() => void connect("MetaMask")}
          disabled={r.busy || !r.connection}
        >
          <Wallet size={19} />
          Connect MetaMask <ExternalLink size={15} />
        </button>
        {r.connection?.chainId === 31337 && (
          <>
            <h3>Local development wallets</h3>
            <p>Choose a funded Hardhat account for this session.</p>
            <div className="identity-grid">
              {roles.map((name, i) => (
                <button
                  aria-label={name}
                  key={name}
                  onClick={() => void connect(name)}
                  disabled={r.busy}
                >
                  <span className={"avatar a" + i}>{name[0]}</span>
                  <span>
                    {name}
                    <small>
                      {i === 0 ? "Registry issuer" : "Resource owner"}
                    </small>
                  </span>
                  {r.session?.name === name && <Check size={16} />}
                </button>
              ))}
            </div>
          </>
        )}
        {r.walletError && (
          <p className="alert" role="alert">
            {r.walletError}
          </p>
        )}
        {r.session && (
          <button
            onClick={() => {
              r.disconnect();
              close();
            }}
          >
            Disconnect wallet
          </button>
        )}
      </div>
    </Modal>
  );
}
function App() {
  const r = useRegistry(),
    op = useOperations(r);
  const [[page, id], route] = useState(getRoute),
    [wallet, setWallet] = useState(false),
    [menu, setMenu] = useState(false);
  useEffect(() => {
    const onHash = () => {
      route(getRoute());
      setMenu(false);
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  const section = page || "overview",
    c = r.connection,
    net = c ? netName(c.chainId) : "Network";
  const asset = r.data.assets.find((a) => a.uuid === id),
    owned = r.data.assets.filter((a) => same(a.owner, r.session?.address));
  const canIssue = same(r.session?.address, r.data.issuer),
    available = r.session ? owned : r.data.assets;
  const intro =
    section === "allocation"
      ? [
          asset?.name || "Allocation details",
          "Compute allocation record and ownership history.",
        ]
      : intros[section] || [
          "Page unavailable",
          "Choose a workspace view to continue.",
        ];
  useEffect(() => {
    document.title = intro[0] + " · ComputePass";
  }, [intro]);
  const block = Math.max(0, ...r.data.health.map((h) => h.blockNumber ?? 0));
  const openWallet = () => setWallet(true);
  const links = (start: number, end: number) =>
    nav.slice(start, end).map((n) => (
      <a
        key={n.path}
        href={"#" + n.path}
        className={
          section === n.path ||
          (section === "allocation" && n.path === "allocations")
            ? "selected"
            : ""
        }
        aria-current={section === n.path ? "page" : undefined}
      >
        <n.icon size={18} />
        {n.label}
      </a>
    ));
  return (
    <div className="app">
      <a
        className="skip"
        href="#workspace-main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("workspace-main")?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="mast">
        <div className="mast-inner">
          <a className="brand" href="#overview">
            <img src={mark} alt="" />
            <span>
              <span>ComputePass</span>
              <small className="mobile-network">{net}</small>
            </span>
          </a>
          <nav className="desk-nav" aria-label="Workspace">
            {links(0, 6)}
          </nav>
          <div className="toolbar">
            <a href="#network" className="network-chip">
              <i className={r.ready ? "dot" : "dot idle"} />
              {net}
            </a>
            <button
              aria-label="Wallet"
              className="wallet-button"
              onClick={openWallet}
            >
              <Wallet size={16} />
              <span>{r.session ? r.session.name : "Connect wallet"}</span>
              <ChevronDown size={14} />
            </button>
            <button
              className="mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMenu(true)}
            >
              <Menu size={19} />
            </button>
          </div>
        </div>
      </header>
      {menu && (
        <Modal title="Workspace" close={() => setMenu(false)}>
          <nav
            className="mobile-nav"
            aria-label="Workspace"
            onClick={() => setMenu(false)}
          >
            {links(0, 6)}
          </nav>
          <div className="menu-network">
            <i className="dot" />
            {net}
          </div>
        </Modal>
      )}
      <div className="shell">
        <main id="workspace-main" tabIndex={-1}>
          <div className="heading">
            <div>
              <h1>{intro[0]}</h1>
              <p>
                {r.ready && section === "overview" && r.session
                  ? "Compute rights held by " + r.session.name + "."
                  : intro[1]}
              </p>
            </div>
            {r.ready && section === "overview" && canIssue && (
              <a className="heading-action" href="#issue">
                <Plus size={16} /> Issue allocation
              </a>
            )}
          </div>
          {r.error && (
            <div className="alert wide" role="alert">
              <div>
                <strong>Registry unavailable</strong>
                <p>{r.error}</p>
              </div>
              <button onClick={() => void r.refresh()}>Retry</button>
            </div>
          )}
          {!r.session && r.walletError && !wallet && (
            <p className="alert" role="alert">
              {r.walletError}
            </p>
          )}
          <TxNotice op={op} chainId={c?.chainId} />
          {!r.ready && !r.error && section !== "about" && (
            <div className="loading-state" role="status">
              <Radio size={18} />
              <span>Reading the allocation registry…</span>
            </div>
          )}
          {r.ready && section === "overview" && (
            <div className="vstack">
              <Summary
                assets={available}
                registry={!r.session}
                ready={r.ready}
              />
              {r.ready && (
                <Inventory
                  key={r.session?.address || "registry"}
                  assets={available}
                  connected={Boolean(r.session)}
                  wallet={openWallet}
                  registry={!r.session}
                />
              )}
              <section className="panel">
                <div className="panel-head">
                  <h2>
                    <Pulse />
                    Recent activity
                  </h2>
                  <a href="#activity">
                    All activity <ArrowRight size={15} />
                  </a>
                </div>
                <Ledger
                  events={r.data.events}
                  assets={r.data.assets}
                  compact
                  chainId={c?.chainId}
                />
              </section>
            </div>
          )}
          {r.ready && section === "allocations" && (
            <Inventory
              assets={owned}
              connected={Boolean(r.session)}
              wallet={openWallet}
            />
          )}
          {r.ready && section === "issue" && (
            <Issue r={r} open={op.open} wallet={openWallet} />
          )}
          {r.ready &&
            section === "allocation" &&
            (asset ? (
              <Details asset={asset} r={r} open={op.open} />
            ) : (
              <section className="panel">
                <Empty
                  title={
                    r.ready ? "Allocation not found" : "Allocation unavailable"
                  }
                >
                  Check the identifier and current network.
                </Empty>
              </section>
            ))}
          {r.ready && section === "activity" && <Activity r={r} />}{" "}
          {section === "network" && <Diagnostics r={r} />}{" "}
          {section === "about" && <About />}
          <footer>
            <span>
              <Radio size={13} />
              {r.ready
                ? "Registry connected"
                : r.error
                  ? "Registry offline"
                  : "Connecting to registry"}
            </span>
            <span>
              {block
                ? "Block " + block.toLocaleString("en-US")
                : "Block unavailable"}
            </span>
            <a href="#about">
              <BookOpen size={13} />
              Project information
            </a>
          </footer>
        </main>
      </div>
      {wallet && <WalletDialog r={r} close={() => setWallet(false)} />}
      {op.draft && <Confirmation key={op.draft.kind} r={r} op={op} />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
