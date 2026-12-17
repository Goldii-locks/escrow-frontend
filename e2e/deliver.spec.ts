/**
 * #1129 — Playwright E2E flow: deliver a milestone with an attached file as the freelancer.
 *
 * Drives the real UI: open a funded job; click "Mark Delivered" on a Pending
 * milestone; attach a small file; confirm; asserts the build-tx request is for
 * `mark_delivered_with_hash` with a 32-byte hash, and that a plain delivery
 * without a file calls `mark_delivered`. Uses mockWallet + mockApi; no network access.
 */

import { test, expect } from "@playwright/test";
import { mockWallet, lastBuildTx, lastSubmit } from "./support/mockWallet";
import { mockJobs } from "./support/mockApi";

test.use({ storageState: { cookies: [], origins: [] } });

const FREELANCER = "G" + "A".repeat(53) + "WYW";
const CLIENT = "G" + "B".repeat(53) + "WYW";
const ARBITER = "G" + "C".repeat(53) + "WYW";

const deliverJob = {
  id: "CDELIVER00000000000000000000000000000000000000000000000000000000001",
  client: CLIENT,
  freelancer: FREELANCER,
  arbiter: ARBITER,
  funded: true,
  milestones: [{ index: 0, amount: "250000000", status: "Pending" }],
  tokenSymbol: "USDC",
  tokenDecimals: 7,
  role: "freelancer",
};

test.describe("deliver milestone with file", () => {
  test.beforeEach(async ({ page }) => {
    await mockWallet(page, { address: FREELANCER });
    await mockJobs(page, FREELANCER, [deliverJob]);
  });

  test("deliver a milestone with an attached file", async ({ page }) => {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    // Expand the job.
    await page.click('button[aria-expanded="false"]');

    // Click "Mark Delivered" on the milestone.
    await page.click('button:has-text("Mark Delivered")');

    // The DeliverableAttachModal should open.
    await expect(page.getByText(/Mark Delivered/)).toBeVisible();

    // Create a small test file and attach it.
    const fileContent = "test delivery content";
    await page.setInputFiles(
      'input[type="file"]',
      Buffer.from(fileContent, "utf-8"),
      "delivery.txt",
      "text/plain"
    );

    // Confirm delivery.
    await page.click('button:has-text("Confirm Delivery")');

    // Assert build-tx was called with "mark_delivered_with_hash" and a 32-byte hash.
    const buildTx = await lastBuildTx(page);
    expect(buildTx).not.toBeNull();
    expect(buildTx!.method).toBe("mark_delivered_with_hash");
    const args = buildTx!.args as Array<{ type: string; value: string }>;
    // Should have the hash argument (32 bytes = 64 hex chars)
    const hashArg = args.find((a) => a.type === "bytes32" || a.type === "bytes");
    expect(hashArg).toBeDefined();
    expect(hashArg!.value.length).toBe(64); // 32 bytes = 64 hex chars

    // Assert submit was called.
    const submit = await lastSubmit(page);
    expect(submit).not.toBeNull();

    // Verify visible result: milestone status should update to Delivered.
    await expect(page.getByText("Delivered")).toBeVisible({ timeout: 10000 });
  });

  test("plain delivery without a file calls mark_delivered", async ({ page }) => {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    await page.click('button[aria-expanded="false"]');
    await page.click('button:has-text("Mark Delivered")');

    // Don't attach a file, just confirm.
    await page.click('button:has-text("Confirm Delivery")');

    const buildTx = await lastBuildTx(page);
    expect(buildTx).not.toBeNull();
    // Should be the plain mark_delivered method.
    expect(buildTx!.method).toBe("mark_delivered");

    const submit = await lastSubmit(page);
    expect(submit).not.toBeNull();

    await expect(page.getByText("Delivered")).toBeVisible({ timeout: 10000 });
  });
});
