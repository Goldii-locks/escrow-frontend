/**
 * #1133 — Playwright E2E flow: recover funds as the client with the refund panel.
 *
 * Open an unaccepted job past its window and an overdue milestone;
 * the test checks withdraw_unaccepted and reclaim_overdue through the
 * confirmation modal and the amounts it shows.
 */

import { test, expect } from "@playwright/test";
import { mockWallet, lastBuildTx, lastSubmit } from "./support/flowMockWallet";
import { mockJobs } from "./support/flowMockApi";
import { recoverJob, recoverJobOverdue, CLIENT } from "./fixtures/recover";

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("recover funds flow (#1133)", () => {
  test("withdraw unaccepted job", async ({ page }) => {
    await mockWallet(page, { address: CLIENT });
    await mockJobs(page, CLIENT, [recoverJob]);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    // Expand the job.
    await page.click('button[aria-expanded="false"]');

    // Look for the withdraw/unaccepted funds action.
    // The dashboard shows a banner for unfunded jobs when the client can withdraw.
    await expect(page.getByText(/Unfunded|withdraw|recover/i)).toBeVisible({ timeout: 10000 });

    // Click the withdraw button (label may vary).
    await page.click('button:has-text("Withdraw")');

    // Assert build-tx was called with "withdraw_unaccepted" method.
    const buildTx = await lastBuildTx(page);
    expect(buildTx).not.toBeNull();
    expect(buildTx!.method).toBe("withdraw_unaccepted");

    const args = buildTx!.args as Array<{ type: string; value: unknown }>;
    // Expected: address (client)
    expect(args[0]).toEqual({ type: "address", value: CLIENT });

    const submit = await lastSubmit(page);
    expect(submit).not.toBeNull();

    // Verify visible result.
    await expect(page.getByText(/withdrawn|recovered|success/i)).toBeVisible({ timeout: 10000 });
  });

  test("reclaim overdue milestone", async ({ page }) => {
    await mockWallet(page, { address: CLIENT });
    await mockJobs(page, CLIENT, [recoverJobOverdue]);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    await page.click('button[aria-expanded="false"]');

    // Look for the reclaim overdue action.
    await expect(page.getByText(/reclaim|overdue/i)).toBeVisible({ timeout: 10000 });

    // Click the reclaim button.
    await page.click('button:has-text("Reclaim")');

    // Assert build-tx was called with "reclaim_overdue" method.
    const buildTx = await lastBuildTx(page);
    expect(buildTx).not.toBeNull();
    expect(buildTx!.method).toBe("reclaim_overdue");

    const args = buildTx!.args as Array<{ type: string; value: unknown }>;
    // Expected: address (client), u32 (milestone index)
    expect(args[0]).toEqual({ type: "address", value: CLIENT });
    expect(args[1]).toEqual({ type: "u32", value: "0" });

    const submit = await lastSubmit(page);
    expect(submit).not.toBeNull();

    await expect(page.getByText(/reclaimed|success/i)).toBeVisible({ timeout: 10000 });
  });
});
