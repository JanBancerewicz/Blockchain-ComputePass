import { test, expect } from "@playwright/test";

test("issuer previews GPU-hours and selects a local recipient by name", async ({
  page,
}) => {
  await page.goto("/#issue");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByRole("button", { name: "Issuer", exact: true }).click();
  await page.getByRole("button", { name: "Use Alice" }).click();
  await expect(page.getByLabel("Recipient wallet")).toHaveValue(
    "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  );
  await page.getByLabel("GPU count").fill("3");
  await page.getByLabel("Duration (minutes)").fill("90");
  await expect(
    page.getByRole("region", { name: "Allocation preview" }),
  ).toContainText("4.5 GPU-hours");
});
