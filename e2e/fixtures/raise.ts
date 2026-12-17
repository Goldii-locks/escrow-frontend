/**
 * Fixture for #1131 — raise a dispute with a reason and keep the backup text.
 *
 * A funded job with a Pending or Delivered milestone. The freelancer or
 * client can raise a dispute.
 */

import type { MockJob } from "../support/mockApi";

export const FREELANCER = "G" + "A".repeat(53) + "WYW";
export const CLIENT = "G" + "B".repeat(53) + "WYW";
export const ARBITER = "G" + "C".repeat(53) + "WYW";

export const raiseJob: MockJob = {
  id: "CRAISE000000000000000000000000000000000000000000000000000000000001",
  client: CLIENT,
  freelancer: FREELANCER,
  arbiter: ARBITER,
  funded: true,
  milestones: [
    { index: 0, amount: "250000000", status: "Delivered" },
  ],
  tokenSymbol: "USDC",
  tokenDecimals: 7,
  role: "freelancer",
  latestEventType: "milestone_delivered",
  latestEventAt: "2026-01-15T10:00:00Z",
  latestLedger: 3000000,
};

export const raiseJobClient: MockJob = {
  ...raiseJob,
  role: "client",
};
