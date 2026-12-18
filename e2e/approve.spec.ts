/**
 * #1130 — Playwright E2E flow: approve a delivered milestone as the client.
 *
 * Open the release confirmation, confirm; the test checks approve_milestone
 * with the client and the index, and a partial release calls approve_partial
 * with the amount in base units.
 */

import { test, expect } from "@playwright/test";
import { mockWallet, lastBuildTx, lastSubmit } from "../support/mockWallet";
import { mockJobs } from "../support/mockApi";
import { approveJob, partialReleaseJob, CLIENT, FREELANCER } from "../fixtures/approve";

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("approve milestone flow (#1130)", () => {
  test("approve a delivered milestone", async ({ page }) => {
    await mockWallet(page, { address: CLIENT });
    await mockJobs(page, CLIENT, [approveJob]);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    // Expand the job.
    await page.click('button[aria-expanded="false"]');

    // Click "Approve" on the delivered milestone.
    await page.click('button:has-text("Approve")');

    // The ReleaseConfirmModal should open.
    await expect(page.getByTestId("release-confirm-modal")).toBeVisible({ timeout: 10000 });

    // Click confirm.
    await page.click('button:has-text("Confirm")');

    // Assert build-tx was called with "approve_milestone" method.
    const buildTx = await lastBuildTx(page);
    expect(buildTx).not.toBeNull();
    expect(buildTx!.method).toBe("approve_milestone");

    const args = buildTx!.args as Array<{ type: string; value: unknown }>;
    // Expected args: address (client), u32 (milestone index)
    expect(args[0]).toEqual({ type: "address", value: CLIENT });
    expect(args[1]).toEqual({ type: "u32", value: "0" });

    const submit = await lastSubmit(page);
    expect(submit).not.toBeNull();

    // Verify visible result: milestone status updates to Released.
    await expect(page.getByText(/Released|Approved/)).toBeVisible({ timeout: 10000 });
  });

  test("partial release calls approve_partial with amount", async ({ page }) => {
    await mockWallet(page, { address: CLIENT });
    await mockJobs(page, CLIENT, [partialReleaseJob]);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    await page.click('button[aria-expanded="false"]');

    // Fill partial amount input.
    const partialAmount = "100000000"; // 100M stroops = 10 USDC
    await page.fill('input[data-testid="partial-amount-input"]', partialAmount);

    // Click the partial release button.
    await page.click('button[data-testid="partial-release-btn"]');

    // ReleaseConfirmModal should open for partial release.
    await expect(page.getByTestId("release-confirm-modal")).toBeVisible({ timeout: 10000 });

    await page.click('button:has-text("Confirm")');

    // Assert build-tx was called with "approve_partial" method.
    const buildTx = await lastBuildTx(page);
    expect(buildTx).not.toBeNull();
    expect(buildTx!.method).toBe("approve_partial");

    const args = buildTx!.args as Array<{ type: string; value: unknown }>;
    // Expected args: address (client), u32 (milestone index), i128 (amount)
    expect(args[0]).toEqual({ type: "address", value: CLIENT });
    expect(args[1]).toEqual({ type: "u32", value: "0" });
    expect(args[2]).toEqual({ type: "i128", value: partialAmount });

    const submit = await lastSubmit(page);
    expect(submit).not.toBeNull();

    await expect(page.getByText(/Partially Released|Released/)).toBeVisible({ timeout: 10000 });
  });
});
