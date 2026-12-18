/**
 * #1130 — Playwright E2E flow: approve a delivered milestone as the client.
 *
 * Open the release confirmation and confirm; the test checks that
 * approve_milestone was built with the client and the index, and that a partial
 * release builds approve_partial with the amount in base units.
 */
import { test, expect } from "@playwright/test";
import { startFlow } from "./support/flow";
import { TEST_ADDRESS } from "./support/mockWallet";
import { flowJob } from "./fixtures/flow";

test.skip(({ browserName }) => browserName !== "chromium", "flow tests run on chromium");

test.describe("approve milestone flow (#1130)", () => {
  test("approve a delivered milestone", async ({ page }) => {
    const job = flowJob({
      seed: 3,
      role: "client",
      milestones: [{ amount: "250000000", status: "Delivered" }],
    });
    const { tx, api } = await startFlow(page, [job]);

    await page.goto("/dashboard");
    // The first job is expanded automatically once its detail has loaded.
    await page
      .getByRole("button", { name: /^Approve/ })
      .first()
      .click();

    await expect(page.getByTestId("release-confirm-modal")).toBeVisible();
    await page
      .getByTestId("release-confirm-modal")
      .getByRole("button", { name: "Approve & Release" })
      .click();

    await expect.poll(() => tx.submits.length).toBe(1);
    expect(tx.lastBuild()).toMatchObject({
      contractId: job.id,
      method: "approve_milestone",
      sourceAddress: TEST_ADDRESS,
      args: [
        { type: "address", value: TEST_ADDRESS },
        { type: "u32", value: "0" },
      ],
    });
    api.assertNoUnexpectedCalls();
  });

  test("partial release builds approve_partial with the amount", async ({ page }) => {
    const job = flowJob({
      seed: 3,
      role: "client",
      milestones: [{ amount: "500000000", status: "Delivered" }],
    });
    const { tx, api } = await startFlow(page, [job]);

    await page.goto("/dashboard");
    // 10 USDC at 7 decimals.
    await page.getByTestId("partial-amount-input").fill("10");
    await page.getByTestId("partial-release-btn").click();

    await expect(page.getByTestId("release-confirm-modal")).toBeVisible();
    await page
      .getByTestId("release-confirm-modal")
      .getByRole("button", { name: /Release|Approve/ })
      .last()
      .click();

    await expect.poll(() => tx.submits.length).toBe(1);
    expect(tx.lastBuild()).toMatchObject({
      contractId: job.id,
      method: "approve_partial",
      args: [
        { type: "address", value: TEST_ADDRESS },
        { type: "u32", value: "0" },
        { type: "i128", value: "100000000" },
      ],
    });
    api.assertNoUnexpectedCalls();
  });
});
