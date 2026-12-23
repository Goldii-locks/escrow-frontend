/**
 * #1129 — Playwright E2E flow: deliver a milestone as the freelancer.
 *
 * Every delivery needs a file, link or note and is anchored on chain by its
 * 32-byte hash, so the app builds mark_delivered_with_hash; with nothing
 * attached it refuses to send anything.
 */
import { test, expect } from "@playwright/test";
import { startFlow } from "./support/flow";
import { TEST_ADDRESS } from "./support/mockWallet";
import { flowJob } from "./fixtures/flow";

test.skip(({ browserName }) => browserName !== "chromium", "flow tests run on chromium");

/** The app stores the content off-chain, best-effort, before the transaction. */
const storeDeliverable = (jobId: string) => ({
  method: "POST" as const,
  path: `/api/jobs/${jobId}/deliverable`,
  respond: { json: { success: true } },
});

function deliverableJob() {
  return flowJob({
    seed: 9,
    role: "freelancer",
    milestones: [{ amount: "250000000", status: "Pending" }],
  });
}

test.describe("deliver milestone flow (#1129)", () => {
  test("deliver with an attached file", async ({ page }) => {
    const job = deliverableJob();
    const { tx, api } = await startFlow(page, [job], [storeDeliverable(job.id)]);

    await page.goto("/dashboard");
    await page.getByTestId("mark-delivered-button").click();
    await expect(page.getByTestId("deliverable-attach-modal")).toBeVisible();
    await page.getByTestId("deliverable-attach-modal-file").setInputFiles({
      name: "delivery.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("test delivery content"),
    });
    await page.getByTestId("deliverable-attach-modal-confirm").click();

    await expect.poll(() => tx.submits.length).toBe(1);
    const build = tx.lastBuild();
    expect(build).toMatchObject({ contractId: job.id, method: "mark_delivered_with_hash" });
    expect(build?.args.slice(0, 2)).toEqual([
      { type: "address", value: TEST_ADDRESS },
      { type: "u32", value: "0" },
    ]);
    expect(build?.args[2]).toEqual({
      type: "bytes",
      value: expect.stringMatching(/^[0-9a-f]{64}$/i),
    });
    api.assertNoUnexpectedCalls();
  });

  test("deliver with a note only", async ({ page }) => {
    const job = deliverableJob();
    const { tx, api } = await startFlow(page, [job], [storeDeliverable(job.id)]);

    await page.goto("/dashboard");
    await page.getByTestId("mark-delivered-button").click();
    await page.getByTestId("deliverable-attach-modal-note").fill("All pages shipped.");
    await page.getByTestId("deliverable-attach-modal-confirm").click();

    await expect.poll(() => tx.submits.length).toBe(1);
    expect(tx.lastBuild()).toMatchObject({
      contractId: job.id,
      method: "mark_delivered_with_hash",
    });
    api.assertNoUnexpectedCalls();
  });

  test("an empty delivery is refused", async ({ page }) => {
    const { tx, api } = await startFlow(page, [deliverableJob()]);

    await page.goto("/dashboard");
    await page.getByTestId("mark-delivered-button").click();
    await page.getByTestId("deliverable-attach-modal-confirm").click();

    await expect(page.getByTestId("deliverable-attach-modal-error")).toContainText(
      "Attach a link, note, or file"
    );
    expect(tx.builds).toHaveLength(0);
    api.assertNoUnexpectedCalls();
  });
});
