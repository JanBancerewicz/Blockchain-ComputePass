import { test, expect, type Page } from "@playwright/test";
import { Wallet, encryptKeystoreJsonSync } from "ethers";
import { resolve } from "node:path";

// User-held keys: encrypted keystores opened in the browser, never in the node.
async function keystore(name: string) {
  const wallet = Wallet.createRandom();
  const password = name + "-password";
  const json = encryptKeystoreJsonSync(wallet, password, { scrypt: { N: 1024 } });
  return { name, address: wallet.address, password, json };
}
type Key = Awaited<ReturnType<typeof keystore>>;
async function unlock(page: Page, key: Key) {
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByLabel("Keystore file").setInputFiles({
    name: key.name + ".json",
    mimeType: "application/json",
    buffer: Buffer.from(key.json),
  });
  await page.getByLabel("Keystore password").fill(key.password);
  await page.getByRole("button", { name: "Unlock keystore" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
async function use(page: Page, label: string) {
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: label, exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("keystore owners demonstrate rejection, offline signature and replay in the console", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const [alice, charlie] = await Promise.all([keystore("alice"), keystore("charlie")]);
  await page.goto("/");
  await unlock(page, alice);
  await unlock(page, charlie);
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByLabel("Key custody")).toContainText("charlie.json");
  await page.getByRole("button", { name: "Close dialog" }).click();

  await use(page, "Issuer");
  await page.goto("/#issue");
  const name = "Keystore demo " + Date.now();
  await page.getByLabel("Allocation name").fill(name);
  await page.getByRole("button", { name: "Use Alice (keystore)" }).click();
  await page.getByLabel("Cluster", { exact: true }).fill("Demo pool");
  await page.getByRole("button", { name: "Issue allocation", exact: true }).click();
  await page.getByRole("button", { name: "Confirm issuance" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  const uuid = new URL(page.url()).hash.split("/")[1];

  await use(page, "Alice (keystore)");
  await page.goto("/#lab");
  const sign = page.getByRole("region", { name: "Offline signature, replay and conflict" });
  await sign.getByLabel("Allocation UUID").fill(uuid);
  await sign.getByRole("button", { name: "Use Charlie (keystore)" }).first().click();
  await sign.getByRole("button", { name: "Sign transfer" }).click();
  await expect(sign.getByLabel("Signed envelope")).toContainText(alice.address);
  await sign.getByRole("button", { name: "Submit without signature" }).click();
  await expect(sign.getByRole("status").first()).toContainText("REJECTED");
  await use(page, "Charlie (keystore)");
  await page.goto("/#allocation/" + uuid);
  await page.getByRole("button", { name: "Attempt transfer" }).click();
  await page.getByRole("button", { name: "Submit attempt" }).click();
  const rejection = page.getByRole("dialog").getByRole("status");
  await expect(rejection).toContainText("REJECTED");
  await expect(rejection).toContainText("OwnerOnly");
  await expect(rejection).toContainText("0 (reverted)");
  await page.getByRole("button", { name: "Close", exact: true }).click();

  await use(page, "Alice (keystore)");
  await page.goto("/#lab");
  await expect(sign.getByLabel("Signed envelope")).toContainText(alice.address);
  await sign.getByRole("button", { name: "Submit via Primary" }).click();
  await expect(sign.getByRole("status").first()).toContainText("SUCCESS");
  await expect(sign.getByRole("status").first()).toContainText(charlie.address);
  await sign.getByRole("button", { name: "Submit via Secondary" }).click();
  await expect(sign.getByRole("status").first()).toContainText("Replay refused");
  await expect(sign.getByRole("status").first()).toContainText(
    /Executions of this transaction\s*1/,
  );

  // T10: the standalone verifier reads the chain without any console code.
  const verifier = await page.context().newPage();
  await verifier.goto("file://" + resolve("tools/verifier.html"));
  await verifier.getByLabel("Allocation UUID").fill(uuid);
  await verifier
    .getByLabel("RPC source 1")
    .fill(process.env.TEST_RPC_SECONDARY ?? "http://127.0.0.1:8546");
  await verifier
    .getByLabel("RPC source 2 (optional)")
    .fill(process.env.TEST_RPC_PRIMARY ?? "http://127.0.0.1:8545");
  await verifier.getByRole("button", { name: "Verify owner and status" }).click();
  await expect(verifier.getByText("SOURCES AGREE")).toBeVisible();
  await expect(verifier.locator("#out")).toContainText(charlie.address.toLowerCase());
  await expect(verifier.locator("#out")).toContainText("ACTIVE");
  expect(errors).toEqual([]);
});
