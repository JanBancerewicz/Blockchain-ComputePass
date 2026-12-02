import { preflight } from "./sepolia-readiness.js";
import { print, run } from "./context.js";

run(async () => {
  const { RPC_PRIMARY, RPC_SECONDARY } = process.env;
  const urls =
    RPC_PRIMARY || RPC_SECONDARY
      ? [RPC_PRIMARY, RPC_SECONDARY]
      : [
          "https://ethereum-sepolia-rpc.publicnode.com",
          "https://sepolia.gateway.tenderly.co",
        ];
  const result = await preflight(urls, process.argv.slice(2));
  print(result);
  if (result.accounts.some((account) => account.balanceWei === "0")) {
    throw new Error("A participant has zero Sepolia ETH at the checked block.");
  }
});
