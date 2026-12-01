// One transient Hardhat chain, exposed through two local transports for failover drills.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const acceptance = process.argv.includes("--acceptance");
const children = new Set();
const host = "127.0.0.1";
const primary = new URL(
  "http://" +
    host +
    ":" +
    (process.env.RPC_PORT || (acceptance ? "18545" : "8545")),
);
const secondary = new URL(
  "http://" +
    host +
    ":" +
    (process.env.SECONDARY_PORT || (acceptance ? "18546" : "8546")),
);
const env = {
  ...process.env,
  LOCAL_RPC_URL: primary.origin,
  VITE_RPC_PRIMARY: primary.origin,
  VITE_RPC_SECONDARY: secondary.origin,
  VITE_CHAIN_ID: "31337",
};
if (acceptance) {
  env.DEPLOYMENT_FILE = resolve(
    await mkdtemp(resolve(tmpdir(), "computepass-")),
    "deployment.json",
  );
  env.CHAIN_ID = "31337";
  env.RPC_PRIMARY = primary.origin;
  env.RPC_SECONDARY = secondary.origin;
}
let stopping = false;
function start(binary, args, cwd) {
  const child = spawn(resolve("node_modules/.bin", binary), args, {
    cwd,
    env,
    stdio: "inherit",
  });
  children.add(child);
  child.once("exit", () => children.delete(child));
  return child;
}
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  proxy.closeAllConnections();
  proxy.close();
  for (const child of children) child.kill("SIGTERM");
}
const proxy = createServer(async (req, res) => {
  // Only serve the development RPC on loopback. Browser requests use JSON POST.
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  if (req.method === "OPTIONS") {
    res.writeHead(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(405).end();
    return;
  }
  try {
    const upstream = await fetch(primary, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: req,
      duplex: "half",
      signal: AbortSignal.timeout(15000),
    });
    res
      .writeHead(upstream.status, { "Content-Type": "application/json" })
      .end(await upstream.text());
  } catch {
    res.writeHead(502).end("Local chain unavailable");
  }
});
process.once("SIGINT", () => shutdown(0));
process.once("SIGTERM", () => shutdown(0));

try {
  proxy.listen(Number(secondary.port), host);
  await once(proxy, "listening");
  // Refuse to deploy over an existing user's local chain.
  const probe = createServer();
  probe.listen(Number(primary.port), host);
  await once(probe, "listening");
  await new Promise((resolve) => probe.close(resolve));
  const chain = start(
    "hardhat",
    ["node", "--hostname", host, "--port", primary.port],
    "packages/contracts",
  );
  chain.once("exit", (code) => shutdown(code || 1));
  let ready = false;
  for (let attempt = 0; attempt < 120 && !stopping; attempt++) {
    try {
      const response = await fetch(primary, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "eth_chainId",
          params: [],
        }),
        signal: AbortSignal.timeout(1000),
      });
      ready = (await response.json()).result === "0x7a69";
    } catch {
      /* The node may still be opening its listener. */
    }
    if (ready) break;
    await delay(250);
  }
  if (!ready) throw new Error("Local chain did not become ready.");
  for (const script of ["deploy", "seed"]) {
    const child = start(
      "hardhat",
      ["run", "scripts/" + script + ".cjs", "--network", "localhost"],
      "packages/contracts",
    );
    const [code] = await once(child, "exit");
    if (code !== 0 || stopping)
      throw new Error("Local initialization interrupted at " + script);
  }
  if (acceptance) {
    const runner = spawn(
      process.execPath,
      ["packages/client/bin/acceptance.js"],
      { env, stdio: "inherit" },
    );
    children.add(runner);
    const [code] = await once(runner, "exit");
    children.delete(runner);
    shutdown(code ?? 1);
  } else {
    const web = start(
      "vite",
      [
        "--host",
        host,
        "--port",
        process.env.WEB_PORT || "5173",
        "--strictPort",
      ],
      "apps/web",
    );
    const [code] = await once(web, "exit");
    shutdown(code ?? 1);
  }
} catch (error) {
  if (!stopping) console.error(error.message);
  shutdown(1);
}
