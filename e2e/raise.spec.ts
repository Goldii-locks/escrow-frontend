/**
 * #1131 — Playwright E2E flow: raise a dispute with a reason.
 *
 * The reason is hashed before it goes on chain, so the test checks that
 * raise_dispute carries the caller, the index and a 32-byte hash, and that the
 * reason text is still shown in the backup panel afterwards (#804).
 */
import { test, expect } from "@playwright/test";
import { startFlow } from "./support/flow";
import { TEST_ADDRESS } from "./support/mockWallet";
import { flowJob, type Role } from "./fixtures/flow";

test.skip(({ browserName }) => browserName !== "chromium", "flow tests run on chromium");

const HASH = /^[0-9a-f]{64}$/i;

for (const role of ["freelancer", "client"] as const) {
  const asRole: Role = role;
  test(`raise dispute as ${asRole}`, async ({ page }) => {
    const job = flowJob({
      seed: 4,
      role: asRole,
      milestones: [{ amount: "250000000", status: "Delivered" }],
    });
    const { tx, api } = await startFlow(page, [job]);

    await page.goto("/dashboard");
    await page
      .getByRole("button", { name: /^Dispute/ })
      .first()
      .click();
    await expect(page.getByTestId("dispute-raise-modal")).toBeVisible();

    const reason = `${asRole} dispute: the delivered work does not match the agreement.`;
    await page.getByTestId("dispute-raise-modal-reason").fill(reason);
    await page.getByTestId("dispute-raise-modal-confirm").click();

    // The milestone card's modal hands over to the dashboard's own dispute modal,
    // which asks for the reason again and sends the transaction.
    await page.getByTestId("dispute-raise-modal-reason").fill(reason);
    await page.getByTestId("dispute-raise-modal-confirm").click();

    await expect.poll(() => tx.submits.length).toBe(1);
    const build = tx.lastBuild();
    expect(build).toMatchObject({ contractId: job.id, method: "raise_dispute" });
    expect(build?.args[0]).toEqual({ type: "address", value: TEST_ADDRESS });
    expect(build?.args[1]).toEqual({ type: "u32", value: "0" });
    expect(build?.args[2]).toEqual({ type: "bytes", value: expect.stringMatching(HASH) });

    await expect(page.getByTestId("dispute-reason-backup-panel")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(reason)).toBeVisible();
    api.assertNoUnexpectedCalls();
  });
}
