/**
 * e2e tests: skip-to-main-content link (#1083)
 *
 * Verifies that pressing Tab once on page load focuses the skip link, and
 * pressing Enter moves focus to the #main-content region.
 *
 * Routes covered: /, /dashboard, /create, /admin
 *
 * Auth notes:
 *   /dashboard and /admin need a connected wallet in state; we use the
 *   existing mockWallet helper so the real page renders rather than the
 *   "Connect your wallet" fallback. / and /create work without auth.
 *   All external traffic is blocked via route interception (same pattern
 *   as smoke.spec.ts) so the run is hermetic.
 */

import { test, expect, type Page } from "@playwright/test";
import { mockWallet } from "./support/mockWallet";
import { mockApi } from "./support/mockApi";

// Block anything that leaves the static site — same as smoke.spec.ts.
test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(`${baseURL}/api/`)) {
      return route.fulfill({ json: { success: true, data: [] } });
    }
    if (url.startsWith(baseURL!) || url.startsWith("data:")) {
      return route.continue();
    }
    return route.fulfill({ status: 200, json: {} });
  });
});

async function assertSkipLink(page: Page, route: string) {
  await page.goto(route, { waitUntil: "domcontentloaded" });

  // Exactly one #main-content element — no duplicates.
  await expect(page.locator("#main-content")).toHaveCount(1);

  // Tab once → skip link is focused and visible.
  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: /skip to main content/i });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeVisible();

  // Enter → focus moves to the main content region.
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();

  // URL hash is updated.
  await expect(page).toHaveURL(/#main-content$/);
}

test("skip link – /: Tab focuses link, Enter moves focus to #main-content", async ({ page }) => {
  await assertSkipLink(page, "/");
});

test("skip link – /dashboard: Tab focuses link, Enter moves focus to #main-content", async ({
  page,
}) => {
  await mockWallet(page);
  await mockApi(page, []);
  await assertSkipLink(page, "/dashboard");
});

test("skip link – /create: Tab focuses link, Enter moves focus to #main-content", async ({
  page,
}) => {
  await mockWallet(page);
  await mockApi(page, []);
  await assertSkipLink(page, "/create");
});

test("skip link – /admin: Tab focuses link, Enter moves focus to #main-content", async ({
  page,
}) => {
  await mockWallet(page);
  await mockApi(page, []);
  await assertSkipLink(page, "/admin");
});
