/**
 * mockApi.ts — mock REST API responses for Playwright E2E flow tests.
 *
 * Provides helpers to stub:
 *   GET /api/jobs/by-wallet/:address   → job list payload
 *
 * Usage:
 *   import { mockJobs } from "../support/mockApi";
 *   await mockJobs(page, address, jobs);  // before the page loads
 */

import { type Page } from "@playwright/test";

export interface MockJob {
  id: string;
  client: string;
  freelancer: string;
  arbiter: string;
  funded: boolean;
  milestones: Array<{ index: number; amount: string; status: string }>;
  tokenSymbol: string;
  tokenDecimals: number;
  role: string;
  latestEventType?: string;
  latestEventAt?: string;
  latestLedger?: number;
}

export function mockJobs(page: Page, address: string, jobs: MockJob[]): void {
  page.route(`**/api/jobs/by-wallet/${encodeURIComponent(address)}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { jobs, page: 1, limit: 5, total: jobs.length },
      }),
    });
  });
}

export function mockJobsEmpty(page: Page, address: string): void {
  mockJobs(page, address, []);
import type { Page, Request } from "@playwright/test";

export type MockResponse = {
  status?: number;
  json: unknown;
};

/**
 * One fixture route. `path` is matched against the request path (no query
 * string); a string must match exactly, a RegExp is tested.
 */
export interface MockRoute {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string | RegExp;
  respond: MockResponse | ((request: Request) => MockResponse | Promise<MockResponse>);
}

export interface RecordedCall {
  method: string;
  path: string;
  search: string;
  body: unknown;
}

export interface MockApi {
  /** Every `/api/...` request the page made, in order. */
  calls: RecordedCall[];
  /** `/api/...` requests that had no matching route (answered with 501). */
  unexpected: RecordedCall[];
  /** Throws if any unexpected `/api/...` request was made. Call at the end of a test. */
  assertNoUnexpectedCalls(): void;
}

function parseBody(request: Request): unknown {
  const raw = request.postData();
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * Answers the app's `/api/...` calls from fixtures and records every call.
 *
 * Any `/api/...` request without a matching route gets a 501 and is recorded
 * in `unexpected`; {@link MockApi.assertNoUnexpectedCalls} fails the test.
 * Requests that leave the site (Soroban RPC, Horizon, wallet CDNs) are
 * answered with an empty 200 so the run stays hermetic.
 */
export async function mockApi(page: Page, routes: MockRoute[]): Promise<MockApi> {
  const api: MockApi = {
    calls: [],
    unexpected: [],
    assertNoUnexpectedCalls() {
      if (api.unexpected.length > 0) {
        const list = api.unexpected.map((c) => `${c.method} ${c.path}${c.search}`).join("\n  ");
        throw new Error(`mockApi: unexpected API request(s):\n  ${list}`);
      }
    },
  };

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pageOrigin = new URL(page.url() === "about:blank" ? request.url() : page.url()).origin;
    const isApi = url.pathname.startsWith("/api/");

    if (!isApi) {
      if (url.origin === pageOrigin || url.protocol === "data:") return route.continue();
      return route.fulfill({ status: 200, json: {} });
    }

    const call: RecordedCall = {
      method: request.method(),
      path: url.pathname,
      search: url.search,
      body: parseBody(request),
    };
    api.calls.push(call);

    const match = routes.find(
      (r) =>
        (r.method ?? "GET") === call.method &&
        (typeof r.path === "string" ? r.path === call.path : r.path.test(call.path))
    );
    if (!match) {
      api.unexpected.push(call);
      return route.fulfill({
        status: 501,
        json: { success: false, error: `mockApi: no fixture for ${call.method} ${call.path}` },
      });
    }

    const response =
      typeof match.respond === "function" ? await match.respond(request) : match.respond;
    return route.fulfill({ status: response.status ?? 200, json: response.json });
  });

  return api;
}
