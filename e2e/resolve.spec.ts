/**
 * #1132 — Playwright E2E flow: resolve a dispute as the arbiter.
 *
 * Sign in as the arbiter, open a disputed milestone and choose release or
 * refund; resolve_dispute carries the arbiter, the index, the outcome and a
 * 32-byte decision_hash (#1095).
 */
import { test, expect } from "@playwright/test";
import { startFlow } from "./support/flow";
import { TEST_ADDRESS } from "./support/mockWallet";
import { flowJob } from "./fixtures/flow";

test.skip(({ browserName }) => browserName !== "chromium", "flow tests run on chromium");

const outcomes = [
  { name: "release to freelancer", testId: "arbiter-outcome-release", release: true },
  { name: "refund to client", testId: "arbiter-outcome-refund", release: false },
] as const;

async function resolveAs(page: import("@playwright/test").Page, testId: string) {
  const job = flowJob({
    seed: 5,
    role: "arbiter",
    milestones: [{ amount: "250000000", status: "Disputed" }],
  });
  const flow = await startFlow(page, [job]);
  await page.goto("/dashboard");
  await expect(page.getByTestId("arbiter-action-panel")).toBeVisible();
  await page.getByTestId(testId).check();
  await page.getByTestId("arbiter-confirm-checkbox").check();
  await page.getByTestId("arbiter-submit").click();
  await expect.poll(() => flow.tx.submits.length).toBe(1);
  return { job, ...flow };
}

test.describe("resolve dispute flow (#1132)", () => {
  for (const outcome of outcomes) {
    test(`resolve dispute — ${outcome.name}`, async ({ page }) => {
      const { job, tx, api } = await resolveAs(page, outcome.testId);
      const build = tx.lastBuild();
      expect(build).toMatchObject({ contractId: job.id, method: "resolve_dispute" });
      expect(build?.args.slice(0, 3)).toEqual([
        { type: "address", value: TEST_ADDRESS },
        { type: "u32", value: "0" },
        { type: "bool", value: outcome.release },
      ]);
      // #1095: the contract also takes a 32-byte decision_hash.
      expect(build?.args[3]).toEqual({
        type: "bytes",
        value: expect.stringMatching(/^[0-9a-f]{64}$/i),
      });
      expect(build?.args).toHaveLength(4);
      api.assertNoUnexpectedCalls();
    });
  }
});
