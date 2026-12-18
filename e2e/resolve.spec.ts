/**
 * #1132 — Playwright E2E flow: resolve a dispute as the arbiter.
 *
 * Sign in as the arbiter, open a disputed milestone and choose release or
 * refund. The dashboard currently sends resolve_dispute without the contract's
 * decision_hash argument (#1095); that assertion lives in a test marked
 * test.fail(), so the suite stays green on main and the marker starts failing
 * (and should be removed) when #1095 lands.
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
      api.assertNoUnexpectedCalls();
    });
  }

  test("resolve_dispute carries a 32-byte decision hash", async ({ page }) => {
    // #1095: the app does not send decision_hash yet.
    test.fail(true, "#1095: resolve_dispute is missing the decision_hash argument");
    const { tx } = await resolveAs(page, "arbiter-outcome-release");
    expect(tx.lastBuild()?.args[3]).toEqual({
      type: "bytes",
      value: expect.stringMatching(/^[0-9a-f]{64}$/i),
    });
  });
});
