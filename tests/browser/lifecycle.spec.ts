import { test, expect, type Page } from "@playwright/test";

const alice = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const bob = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";

async function identity(page: Page, name: string) {
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
async function navigate(page: Page, name: string) {
  await page.getByRole("link", { name, exact: true }).first().click();
}

test("issuer, Alice and Bob complete one on-chain allocation lifecycle", async ({
  page,
}) => {
  const name = "Browser verification " + Date.now();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await identity(page, "Issuer");
  await navigate(page, "Issue allocation");
  await page.getByLabel("Allocation name").fill(name);
  await page.getByLabel("Recipient wallet").fill(alice);
  await page.getByLabel("GPU count").fill("2");
  await page.getByLabel("Duration (minutes)", { exact: true }).fill("90");
  await page
    .getByLabel("Cluster", { exact: true })
    .fill("Browser research pool");
  await page
    .getByRole("button", { name: "Issue allocation", exact: true })
    .click();
  await page.getByRole("button", { name: "Confirm issuance" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  const uuid = new URL(page.url()).hash.split("/")[1];
  await identity(page, "Alice");
  await navigate(page, "My allocations");
  await page
    .getByRole("link")
    .filter({ has: page.getByText(name, { exact: true }) })
    .click();
  await page.getByRole("button", { name: "Transfer allocation" }).click();
  await page.getByLabel("Recipient wallet").fill("bad-address");
  await page.getByRole("button", { name: "Confirm transfer" }).click();
  await expect(page.getByRole("alert")).toContainText("valid recipient");
  await page.getByLabel("Recipient wallet").fill(bob);
  await page.getByRole("button", { name: "Confirm transfer" }).click();
  await expect(page.getByText(bob, { exact: true }).first()).toBeVisible();
  await identity(page, "Bob");
  await page.getByRole("button", { name: "Redeem allocation" }).click();
  await page.getByRole("button", { name: "Confirm redemption" }).click();
  await expect(
    page.getByText("Redeemed", { exact: true }).first(),
  ).toBeVisible();
  await navigate(page, "Activity");
  const allocationLink = page.getByRole("link", { name, exact: true });
  const events = page.getByRole("listitem").filter({ has: allocationLink });
  const operations = ["Redeemed", "Transferred", "Issued"];
  await expect(events).toHaveCount(operations.length);
  for (const [index, operation] of operations.entries()) {
    const event = events.nth(index);
    await expect(event.getByText(operation, { exact: true })).toBeVisible();
    await expect(event.getByRole("link", { name, exact: true })).toHaveAttribute(
      "href",
      "#allocation/" + uuid,
    );
  }
  await navigate(page, "Network");
  await expect(
    page.getByRole("heading", { name: "Network & verification" }),
  ).toBeVisible();
  await page.getByRole("combobox").selectOption(uuid);
  await page.getByRole("button", { name: "Verify allocation" }).click();
  await expect(
    page.getByRole("heading", { name: "Sources agree" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
