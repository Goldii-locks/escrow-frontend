/**
 * Fixture for #1129 — deliver a milestone with an attached file as the freelancer.
 *
 * A funded job with one Pending milestone. The freelancer address matches the
 * wallet connected in the test, so the "Mark Delivered" button is enabled.
 */

import type { MockJob } from "../support/mockApi";

export const FREELANCER = "GFREELANCERDELIVER12345678901234567890123456789012";
export const CLIENT = "GCLIENTDELIVER12345678901234567890123456789012345678";
export const ARBITER = "GARBITERDELIVER123456789012345678901234567890123456";

export const deliverJob: MockJob = {
  id: "CDELIVER00000000000000000000000000000000000000000000000000000000001",
  client: CLIENT,
  freelancer: FREELANCER,
  arbiter: ARBITER,
  funded: true,
  milestones: [
    { index: 0, amount: "250000000", status: "Pending" },
  ],
  tokenSymbol: "USDC",
  tokenDecimals: 7,
  role: "freelancer",
  latestEventType: "created",
  latestEventAt: "2026-01-15T10:00:00Z",
  latestLedger: 3000000,
};
