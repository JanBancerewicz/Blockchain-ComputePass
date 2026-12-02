import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { RegistryClient, errorMessage } from "../src/index.js";

export const root = fileURLToPath(new URL("../../../", import.meta.url));
export const inputPath = (path) =>
  resolve(process.env.INIT_CWD || process.cwd(), path);
export async function context() {
  const chainId = Number(process.env.CHAIN_ID || 31337);
  const manifest = JSON.parse(
    await readFile(
      resolve(
        root,
        process.env.DEPLOYMENT_FILE || "apps/web/public/deployment.json",
      ),
      "utf8",
    ),
  );
  if (manifest.chainId !== chainId)
    throw new Error("Configured chain and deployment manifest disagree.");
  const rpcUrls = [process.env.RPC_PRIMARY, process.env.RPC_SECONDARY];
  if (chainId === 31337) {
    rpcUrls[0] ||= "http://127.0.0.1:8545";
    rpcUrls[1] ||= "http://127.0.0.1:8546";
  }
  if (rpcUrls.some((url) => !url))
    throw new Error("Configure RPC_PRIMARY and RPC_SECONDARY for Sepolia.");
  return new RegistryClient({ ...manifest, rpcUrls });
}
export function run(fn) {
  fn().catch((error) => {
    console.error(errorMessage(error));
    process.exitCode = 1;
  });
}
export const print = (data) => console.log(JSON.stringify(data, null, 2));
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
