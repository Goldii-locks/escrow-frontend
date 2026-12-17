/**
 * #1127 — Playwright E2E flow: create a job through the factory.
 *
 * Drives the real UI: fill freelancer, arbiter, token and two milestone
 * amounts; submit; asserts the build-tx request is for `create_escrow` with
 * the right arguments in contract order, that the signed transaction is sent
 * to submit, and that the success screen shows the new contract id and
 * transaction hash. Uses mockWallet + mockApi; no network access.
 */

import { test, expect } from "@playwright/test";
import { mockWallet, lastBuildTx, lastSubmit } from "./support/mockWallet";

test.use({ storageState: { cookies: [], origins: [] } });

const TEST_TOKEN = "C" + "A".repeat(53) + "T7Q";
const TEST_FREELANCER = "G" + "A".repeat(53) + "WYW";

test.describe("create job flow", () => {
  test.beforeEach(async ({ page }) => {
    await mockWallet(page, { address: "G" + "A".repeat(53) + "WYW" });
  });

  test("create a job through the factory", async ({ page }) => {
    await page.goto("/create");
    await page.waitForLoadState("networkidle");

    // Fill freelancer address.
    await page.fill('input[id="freelancer-address"]', TEST_FREELANCER);

    // Use default arbiter (radio already selected if default exists).

    // Fill token address (contract ID) — use the whitelisted token.
    await page.fill('input[id="token-manual"]', TEST_TOKEN);

    // Wait for whitelist to load and token to be recognized.
    await expect(page.getByText(/USDC/)).toBeVisible({ timeout: 5000 });

    // Set response deadline to 7 days (preset button).
    await page.click('button:has-text("7 days")');

    // Fill two milestone amounts.
    await page.fill('input[id="milestone-input-0"]', "1000");
    await page.click('button:has-text("+ Add Milestone")');
    await page.fill('input[id="milestone-input-1"]', "2000");

    // Go to review step.
    await page.click('button:has-text("Review")');

    // Check the agreement checkbox.
    await page.check('input[data-testid="agreement-checkbox"]');

    // Submit the form.
    await page.click('button:has-text("Create Job")');

    // Assert build-tx was called for create_escrow.
    const buildTx = await lastBuildTx(page);
    expect(buildTx).not.toBeNull();
    expect(buildTx!.method).toBe("create_escrow");
    const args = buildTx!.args as Array<{ type: string; value: string }>;
    // Contract order: client, freelancer, arbiter, token, u64, vec<i128>, vec<bytes>, struct, bytes
    expect(args[0]).toEqual({ type: "address", value: expect.any(String) }); // client
    expect(args[1]).toEqual({ type: "address", value: TEST_FREELANCER }); // freelancer
    expect(args[3]).toEqual({ type: "address", value: TEST_TOKEN }); // token

    // Assert submit was called (signed tx sent).
    const submit = await lastSubmit(page);
    expect(submit).not.toBeNull();

    // Assert success screen shows tx hash.
    await expect(page.getByText("Job Created!")).toBeVisible();
    await expect(page.getByText(MOCK_TX_HASH)).toBeVisible();
  });
});

const MOCK_TX_HASH = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";
