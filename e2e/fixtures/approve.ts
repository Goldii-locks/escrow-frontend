/**
 * Fixture for #1130 — approve a delivered milestone as the client.
 *
 * A funded job with a Delivered milestone. The client can approve it.
 */

import type { MockJob } from "../support/mockApi";

export const CLIENT = "G" + "A".repeat(53) + "WYW";
export const FREELANCER = "G" + "B".repeat(53) + "WYW";
export const ARBITER = "G" + "C".repeat(53) + "WYW";

export const approveJob: MockJob = {
  id: "CAPPROVE00000000000000000000000000000000000000000000000000000000001",
  client: CLIENT,
  freelancer: FREELANCER,
  arbiter: ARBITER,
  funded: true,
  milestones: [
    { index: 0, amount: "250000000", status: "Delivered" },
  ],
  tokenSymbol: "USDC",
  tokenDecimals: 7,
  role: "client",
  latestEventType: "milestone_delivered",
  latestEventAt: "2026-01-15T10:00:00Z",
  latestLedger: 3000000,
};

export const partialReleaseJob: MockJob = {
  id: "CPARTIAL00000000000000000000000000000000000000000000000000000000001",
  client: CLIENT,
  freelancer: FREELANCER,
  arbiter: ARBITER,
  funded: true,
  milestones: [
    { index: 0, amount: "500000000", status: "Delivered" },
  ],
  tokenSymbol: "USDC",
  tokenDecimals: 7,
  role: "client",
  latestEventType: "milestone_delivered",
  latestEventAt: "2026-01-15T10:00:00Z",
  latestLedger: 3000000,
};
