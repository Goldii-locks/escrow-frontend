/**
 * #1128 — Playwright E2E flow: fund an escrow as the client.
 *
 * Drives the real UI: open an unfunded job; click fund; asserts the fund
 * call (client address only), the pending banner (TxStatusBanner) and that
 * the list shows funded after the mock indexer returns the new state.
 * Uses mockWallet + mockApi; no network access.
 */

import { test, expect } from "@playwright/test";
import { mockWallet, lastBuildTx, lastSubmit } from "./support/mockWallet";
import { mockJobs } from "./support/mockApi";

test.use({ storageState: { cookies: [], origins: [] } });

const CLIENT = "G" + "A".repeat(53) + "WYW";
const FREELANCER = "G" + "B".repeat(53) + "WYW";
const ARBITER = "G" + "C".repeat(53) + "WYW";

const unfundedJob = {
  id: "CUNFUNDED00000000000000000000000000000000000000000000000000000001",
  client: CLIENT,
  freelancer: FREELANCER,
  arbiter: ARBITER,
  funded: false,
  milestones: [{ index: 0, amount: "250000000", status: "Pending" }],
  tokenSymbol: "USDC",
  tokenDecimals: 7,
  role: "client",
};

const fundedJob = {
  ...unfundedJob,
  funded: true,
};

test.describe("fund escrow flow", () => {
  test.beforeEach(async ({ page }) => {
    await mockWallet(page, { address: CLIENT });
    // Initial job list: one unfunded job.
    await mockJobs(page, CLIENT, [unfundedJob]);
  });

  test("fund an escrow as the client", async ({ page }) => {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    // Expand the job to see the fund button.
    await page.click('button[aria-expanded="false"]');

    // Click "Fund escrow" button.
    await page.click('button:has-text("Fund escrow")');

    // Assert build-tx was called with "fund" method and client address.
    const buildTx = await lastBuildTx(page);
    expect(buildTx).not.toBeNull();
    expect(buildTx!.method).toBe("fund");
    const args = buildTx!.args as Array<{ type: string; value: string }>;
    expect(args).toEqual([{ type: "address", value: CLIENT }]);

    // Assert TxStatusBanner shows pending state.
    await expect(page.getByText(/Funding/)).toBeVisible();

    // Assert submit was called.
    const submit = await lastSubmit(page);
    expect(submit).not.toBeNull();

    // Now mock the funded job list (simulating indexer update).
    await mockJobs(page, CLIENT, [fundedJob]);

    // Wait for poll to refresh (or trigger manual refresh).
    // The dashboard polls every 30s; we can wait for the list to update.
    await expect(page.getByText("Funded")).toBeVisible({ timeout: 10000 });
  });
});
