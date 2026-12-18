/**
 * #1133 — Playwright E2E flow: recover funds as the client with the refund panel.
 *
 * An unaccepted job past its 7-day window and an overdue pending milestone;
 * the test checks withdraw_unaccepted and reclaim_overdue through the refund
 * confirmation modal.
 */
import { test, expect } from "@playwright/test";
import { startFlow } from "./support/flow";
import { TEST_ADDRESS } from "./support/mockWallet";
import { flowJob } from "./fixtures/flow";

test.skip(({ browserName }) => browserName !== "chromium", "flow tests run on chromium");

const DAY_MS = 24 * 60 * 60 * 1000;

test.describe("recover funds flow (#1133)", () => {
  test("withdraw an unaccepted job", async ({ page }) => {
    const job = flowJob({
      seed: 6,
      role: "client",
      milestones: [{ amount: "250000000", status: "Pending" }],
      detail: { fundedAt: Date.now() - 10 * DAY_MS, acceptedCount: 0 },
    });
    const { tx, api } = await startFlow(page, [job]);

    await page.goto("/dashboard");
    await page.getByTestId("refund-panel-withdraw-button").click();
    await expect(page.getByTestId("refund-confirm-modal")).toBeVisible();
    await page.getByTestId("refund-confirm-modal-confirm").click();

    await expect.poll(() => tx.submits.length).toBe(1);
    expect(tx.lastBuild()).toMatchObject({
      contractId: job.id,
      method: "withdraw_unaccepted",
      args: [{ type: "address", value: TEST_ADDRESS }],
    });
    api.assertNoUnexpectedCalls();
  });

  test("reclaim an overdue milestone", async ({ page }) => {
    const job = flowJob({
      seed: 7,
      role: "client",
      milestones: [
        { amount: "250000000", status: "Pending", funded: true, dueAt: Date.now() - 5 * DAY_MS },
      ],
      detail: { fundedAt: Date.now() - 2 * DAY_MS, acceptedCount: 0 },
    });
    const { tx, api } = await startFlow(page, [job]);

    await page.goto("/dashboard");
    await page.getByTestId("refund-panel-reclaim-button-0").click();
    await expect(page.getByTestId("refund-confirm-modal")).toBeVisible();
    await page.getByTestId("refund-confirm-modal-confirm").click();

    await expect.poll(() => tx.submits.length).toBe(1);
    expect(tx.lastBuild()).toMatchObject({
      contractId: job.id,
      method: "reclaim_overdue",
      args: [
        { type: "address", value: TEST_ADDRESS },
        { type: "u32", value: "0" },
      ],
    });
    api.assertNoUnexpectedCalls();
  });
});
