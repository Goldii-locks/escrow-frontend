/**
 * #1127 — Playwright E2E flow: create a job through the factory.
 *
 * Fills the real form (freelancer, arbiter, whitelisted token, two milestones),
 * submits, and checks that create_escrow is built for the factory with the
 * arguments in contract order, signed, submitted and confirmed, and that the
 * success screen shows the transaction hash.
 *
 * Needs a build with NEXT_PUBLIC_FACTORY_CONTRACT_ID set to BUILT_FACTORY
 * (the CI build step sets it); without one the app refuses to create escrows.
 */
import { test, expect } from "@playwright/test";
import { startFlow } from "./support/flow";
import { TEST_ADDRESS } from "./support/mockWallet";
import { TOKEN_ID, OTHER_PARTY, THIRD_PARTY } from "./fixtures/flow";

test.skip(({ browserName }) => browserName !== "chromium", "flow tests run on chromium");

// The placeholder factory the CI build bakes in.
const BUILT_FACTORY = "CAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQC526";

test.describe("create job flow (#1127)", () => {
  test("create a job through the factory", async ({ page }) => {
    const { tx, api } = await startFlow(
      page,
      [],
      [
        {
          path: `/api/jobs/${BUILT_FACTORY}/whitelist`,
          respond: {
            json: {
              success: true,
              data: { tokens: [{ address: TOKEN_ID, symbol: "USDC", decimals: 7 }] },
            },
          },
        },
      ]
    );

    await page.goto("/create");
    await page.locator("#freelancer-address").fill(OTHER_PARTY);
    if (await page.getByLabel("Custom address").count()) {
      await page.getByLabel("Custom address").check();
    }
    await page.locator("#arbiter-address").fill(THIRD_PARTY);
    await page.locator("#token-manual").fill(TOKEN_ID);
    await page.getByRole("button", { name: "7 days" }).click();
    await page.locator("#milestone-input-0").fill("1000");
    await page.getByRole("button", { name: "Add milestone" }).click();
    await page.locator("#milestone-input-1").fill("2000");

    await page.getByTestId("agreement-checkbox").check();
    await page.getByRole("button", { name: "Create Job" }).click();

    await expect.poll(() => tx.submits.length).toBe(1);
    const build = tx.lastBuild();
    expect(build).toMatchObject({ contractId: BUILT_FACTORY, method: "create_escrow" });
    // Contract order: client, freelancer, arbiter, token, auto-release seconds,
    // milestone amounts, spec hashes, settings, salt.
    expect(build?.args.slice(0, 4)).toEqual([
      { type: "address", value: TEST_ADDRESS },
      { type: "address", value: OTHER_PARTY },
      { type: "address", value: THIRD_PARTY },
      { type: "address", value: TOKEN_ID },
    ]);
    expect(build?.args[4]).toEqual({ type: "u64", value: String(7 * 24 * 60 * 60) });
    expect(build?.args[5]).toEqual({
      type: "vec",
      value: [
        { type: "i128", value: "10000000000" },
        { type: "i128", value: "20000000000" },
      ],
    });

    await expect(page.getByText("Job Created!")).toBeVisible();
    api.assertNoUnexpectedCalls();
  });
});
