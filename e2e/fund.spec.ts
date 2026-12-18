/**
 * #1128 — Playwright E2E flow: fund an escrow as the client.
 *
 * Open an unfunded job and press "Fund escrow"; the test checks that `fund`
 * is built for the client address only and that the signed envelope is
 * submitted.
 */
import { test, expect } from "@playwright/test";
import { startFlow } from "./support/flow";
import { TEST_ADDRESS } from "./support/mockWallet";
import { flowJob } from "./fixtures/flow";

test.skip(({ browserName }) => browserName !== "chromium", "flow tests run on chromium");

test.describe("fund escrow flow (#1128)", () => {
  test("fund an escrow as the client", async ({ page }) => {
    const job = flowJob({
      seed: 8,
      role: "client",
      funded: false,
      milestones: [{ amount: "250000000", status: "Pending" }],
    });
    const { tx, api } = await startFlow(page, [job]);

    await page.goto("/dashboard");
    await expect(page.getByText("Escrow Unfunded")).toBeVisible();
    await page.getByRole("button", { name: "Fund escrow", exact: true }).click();

    await expect.poll(() => tx.submits.length).toBe(1);
    expect(tx.lastBuild()).toMatchObject({
      contractId: job.id,
      method: "fund",
      args: [{ type: "address", value: TEST_ADDRESS }],
    });
    api.assertNoUnexpectedCalls();
  });
});
