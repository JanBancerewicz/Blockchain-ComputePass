import { test, expect } from "@playwright/test";

test("workspace renders real seeded allocations and stays within the viewport", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByText("ComputePass", { exact: true }).first(),
  ).toBeVisible();
  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  expect(errors).toEqual([]);
});

test("mobile navigation and wallet errors remain usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByText("Registry connected", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Network", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Network & verification" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Connect MetaMask" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "MetaMask is unavailable",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("injected wallet rejects a wrong chain and clears the session on account changes", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const listeners = new Map<string, () => void>();
    let chain = "0x1";
    const ethereum = {
      async request({ method }: { method: string }) {
        if (method === "eth_chainId") return chain;
        if (method === "eth_requestAccounts" || method === "eth_accounts")
          return ["0x70997970C51812dc3A010C7d01b50e0d17dc79C8"];
        throw Error("Unsupported request");
      },
      on(event: string, callback: () => void) {
        listeners.set(event, callback);
      },
      removeListener(event: string) {
        listeners.delete(event);
      },
    };
    Object.assign(window, { ethereum });
    window.addEventListener("test:local", () => {
      chain = "0x7a69";
    });
    window.addEventListener("test:accounts", () =>
      listeners.get("accountsChanged")?.(),
    );
  });
  await page.goto("/");
  await expect(
    page.getByText("Registry connected", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Connect MetaMask" }).click();
  await expect(page.getByRole("alert")).toContainText("Network mismatch");
  await page.evaluate(() => window.dispatchEvent(new Event("test:local")));
  await page.getByRole("button", { name: "Connect MetaMask" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Wallet", exact: true }),
  ).toContainText("MetaMask");
  await page.evaluate(() => window.dispatchEvent(new Event("test:accounts")));
  await expect(
    page.getByRole("button", { name: "Wallet", exact: true }),
  ).toContainText("Connect wallet");
  await expect(page.getByRole("alert")).toContainText("Wallet changed");
});
