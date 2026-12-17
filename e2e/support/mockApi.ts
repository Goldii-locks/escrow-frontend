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
}
