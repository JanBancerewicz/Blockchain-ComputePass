import { formatEther, getAddress, isAddress, ZeroAddress } from "ethers";
import { assertSigningAccount } from "../src/index.js";
import { connectEndpoints, finalizedSnapshot } from "../src/network.js";

const roles = ["Issuer", "Alice", "Bob", "Charlie"];

export async function preflight(urls, addresses = []) {
  if (urls.length !== 2 || urls.some((url) => !url || !URL.canParse(url)))
    throw new Error("Configure two distinct HTTP RPC endpoints.");
  if (urls.some((url) => !["https:", "http:"].includes(new URL(url).protocol)))
    throw new Error("Configure HTTP RPC endpoints.");
  if (addresses.length !== 0 && addresses.length !== roles.length)
    throw new Error(
      "Supply all four public addresses in order: issuer, Alice, Bob, Charlie.",
    );
  if (
    addresses.some(
      (address) => !isAddress(address) || getAddress(address) === ZeroAddress,
    )
  )
    throw new Error("Supply valid, nonzero public wallet addresses.");
  const participants = addresses.map((address) => getAddress(address));
  if (new Set(participants).size !== participants.length)
    throw new Error("Each participant needs a separate address.");
  for (const address of participants) assertSigningAccount(11155111, address);
  const endpoints = connectEndpoints(urls, 11155111, 8000);
  try {
    const { value: accounts, ...proof } = await finalizedSnapshot(
      endpoints,
      11155111,
      0,
      async (provider, height) =>
        Promise.all(
          participants.map(async (address, i) => {
            const balance = await provider.getBalance(address, height);
            return {
              role: roles[i],
              address,
              balanceWei: balance.toString(),
              balanceEth: formatEther(balance),
            };
          }),
        ),
    );
    return { chainId: 11155111, ...proof, accounts };
  } finally {
    for (const { provider } of endpoints) provider.destroy();
  }
}
