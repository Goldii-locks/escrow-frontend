/**
 * #1131 — Playwright E2E flow: raise a dispute with a reason and keep the backup text.
 *
 * Open the dispute modal, type a reason, submit; the test checks raise_dispute
 * carries the SHA-256 of the reason and that the backup panel shows the
 * reason text afterwards (closed #828 behaviour: the modal stays open on failure).
 */

import { test, expect } from "@playwright/test";
import { mockWallet, lastBuildTx, lastSubmit } from "./support/flowMockWallet";
import { mockJobs } from "./support/flowMockApi";
import { raiseJob, FREELANCER } from "./fixtures/raise";

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("raise dispute flow (#1131)", () => {
  test("raise dispute with reason — modal stays open on failure and shows backup", async ({
    page,
  }) => {
    await mockWallet(page, { address: FREELANCER });
    await mockJobs(page, FREELANCER, [raiseJob]);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    // Expand the job.
    await page.click('button[aria-expanded="false"]');

    // Click "Dispute" on the milestone.
    await page.click('button:has-text("Dispute")');

    // The DisputeRaiseModal should open.
    await expect(page.getByTestId("dispute-raise-modal")).toBeVisible({ timeout: 10000 });

    // Type a reason.
    const reason =
      "The delivered work does not match the agreed requirements. Missing features X, Y, Z.";
    await page.fill('textarea[data-testid="dispute-raise-modal-reason"]', reason);

    // Click "Raise Dispute".
    await page.click('button[data-testid="dispute-raise-modal-confirm"]');

    // Assert build-tx was called with "raise_dispute" method.
    const buildTx = await lastBuildTx(page);
    expect(buildTx).not.toBeNull();
    expect(buildTx!.method).toBe("raise_dispute");

    const args = buildTx!.args as Array<{ type: string; value: unknown }>;
    // Expected args: address (freelancer), u32 (milestone index), string (reason SHA-256)
    expect(args[0]).toEqual({ type: "address", value: FREELANCER });
    expect(args[1]).toEqual({ type: "u32", value: "0" });
    // The reason should be hashed (SHA-256 = 64 hex chars)
    expect(args[2]).toEqual({ type: "string", value: expect.stringMatching(/^[0-9a-f]{64}$/i) });

    const submit = await lastSubmit(page);
    expect(submit).not.toBeNull();

    // The modal should stay open (on failure, #828 behaviour).
    await expect(page.getByTestId("dispute-raise-modal")).toBeVisible();

    // The backup panel should show the reason text.
    await expect(page.getByTestId("dispute-reason-backup-panel")).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(reason)).toBeVisible();
  });

  test("raise dispute as client", async ({ page }) => {
    const { raiseJobClient, CLIENT } = await import("./fixtures/raise");

    await mockWallet(page, { address: CLIENT });
    await mockJobs(page, CLIENT, [raiseJobClient]);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    await page.click('button[aria-expanded="false"]');
    await page.click('button:has-text("Dispute")');
    await expect(page.getByTestId("dispute-raise-modal")).toBeVisible({ timeout: 10000 });

    const reason = "Client dispute reason: funds released incorrectly.";
    await page.fill('textarea[data-testid="dispute-raise-modal-reason"]', reason);
    await page.click('button[data-testid="dispute-raise-modal-confirm"]');

    const buildTx = await lastBuildTx(page);
    expect(buildTx).not.toBeNull();
    expect(buildTx!.method).toBe("raise_dispute");

    const args = buildTx!.args as Array<{ type: string; value: unknown }>;
    expect(args[0]).toEqual({ type: "address", value: CLIENT });
    expect(args[1]).toEqual({ type: "u32", value: "0" });
    expect(args[2]).toEqual({ type: "string", value: expect.stringMatching(/^[0-9a-f]{64}$/i) });

    const submit = await lastSubmit(page);
    expect(submit).not.toBeNull();

    await expect(page.getByTestId("dispute-raise-modal")).toBeVisible();
    await expect(page.getByTestId("dispute-reason-backup-panel")).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(reason)).toBeVisible();
  });
});
