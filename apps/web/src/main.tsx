import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity as Pulse,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Cpu,
  Database,
  ExternalLink,
  History,
  Layers3,
  LayoutDashboard,
  Menu,
  Network,
  Plus,
  Radio,
  Server,
  Ticket,
  Wallet,
  X,
} from "lucide-react";
import {
  AssetRows,
  Distribution,
  Empty,
  Inventory,
  Summary,
  number,
  same,
  selectAssets,
  short,
} from "./allocations";
import {
  About,
  Activity,
  Diagnostics,
  Ledger,
  Modal,
  OverviewLinks,
} from "./ledger";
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
    "Monitor GPU allocations, available capacity and on-chain activity.",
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
                  ? number(Number(r.balance)) + " test ETH"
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
      {menu && (
        <button
          className="backdrop"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "rail visible" : "rail"}>
        <a className="brand" href="#overview">
          <img src="/mark.svg" alt="" />
          <span>ComputePass</span>
        </a>
        <button
          className="mobile-close icon-btn"
          aria-label="Close menu"
          onClick={() => setMenu(false)}
        >
          <X />
        </button>
        <nav aria-label="Main navigation">
          <p>Workspace</p>
          {links(0, 3)}
          <p>Registry</p>
          {links(3, 5)}
        </nav>
        <div className="rail-bottom">
          <nav aria-label="Project">{links(5, 6)}</nav>
          <div className="rail-network">
            <span className="node-glyph">
              <Server size={18} />
            </span>
            <div>
              <strong>{net}</strong>
              <small>{c ? "Chain " + c.chainId : "Initializing"}</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="shell">
        <header>
          <div className="breadcrumb">
            <button
              className="mobile-menu icon-btn"
              aria-label="Open navigation"
              onClick={() => setMenu(true)}
            >
              <Menu />
            </button>
            <Cpu size={16} />
            <span>Console</span>
            <ChevronRight size={13} />
            <strong>
              {section === "allocation"
                ? "Allocation"
                : nav.find((n) => n.path === section)?.label || "Workspace"}
            </strong>
          </div>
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
              <span>
                {r.session
                  ? r.session.name + " · " + short(r.session.address)
                  : "Connect wallet"}
              </span>
              <ChevronDown size={14} />
            </button>
          </div>
        </header>
        <main id="workspace-main" tabIndex={-1}>
          <div className="heading">
            <div>
              <h1>{intro[0]}</h1>
              <p>{intro[1]}</p>
            </div>
            {section === "overview" && (
              <a
                className="heading-action"
                href={canIssue ? "#issue" : "#allocations"}
              >
                {canIssue ? <Plus size={16} /> : <Layers3 size={16} />}{" "}
                {canIssue ? "Issue allocation" : "My allocations"}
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
          {section === "overview" && (
            <div className="vstack">
              <Summary
                assets={available}
                registry={!r.session}
                ready={r.ready}
              />
              <div className="overview-grid">
                <section className="panel">
                  <div className="panel-head">
                    <h2>
                      <Ticket />{" "}
                      {r.session ? "Your allocations" : "Registry allocations"}
                    </h2>
                    <span className="count">
                      {r.ready ? available.length : "—"}
                    </span>
                  </div>
                  {available.length ? (
                    <AssetRows
                      assets={selectAssets(
                        available,
                        "",
                        "ALL",
                        "recent",
                      ).slice(0, 4)}
                    />
                  ) : (
                    <Empty
                      title={
                        r.ready
                          ? "No allocations yet"
                          : r.error
                            ? "Allocation data unavailable"
                            : "Reading allocations…"
                      }
                    >
                      {r.ready &&
                        "New allocations appear here when issuance is confirmed."}
                    </Empty>
                  )}
                  <div className="panel-foot">
                    <a href={r.session ? "#allocations" : "#activity"}>
                      {r.session
                        ? "View my allocations"
                        : "Explore registry activity"}
                      <ArrowRight size={15} />
                    </a>
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-head">
                    <h2>
                      <Pulse />
                      Recent activity
                    </h2>
                    <a href="#activity" aria-label="View all activity">
                      <ArrowRight size={17} />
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
              <div className="overview-grid">
                <Distribution assets={available} />
                <section className="panel">
                  <div className="panel-head">
                    <h2>
                      <Database />
                      Workspace actions
                    </h2>
                  </div>
                  <OverviewLinks canIssue={canIssue} />
                </section>
              </div>
            </div>
          )}
          {section === "allocations" && (
            <Inventory
              assets={owned}
              connected={Boolean(r.session)}
              wallet={openWallet}
            />
          )}
          {section === "issue" && (
            <Issue r={r} open={op.open} wallet={openWallet} />
          )}
          {section === "allocation" &&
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
          {section === "activity" && <Activity r={r} />}{" "}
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
