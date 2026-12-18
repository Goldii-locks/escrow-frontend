/**
 * Fixture for #1132 — resolve a dispute as the arbiter.
 *
 * A funded job with a Disputed milestone. The arbiter address matches the
 * wallet connected in the test, so the ArbiterActionPanel is shown.
 */

import type { MockJob } from "../support/mockApi";

export const ARBITER = "G" + "A".repeat(53) + "WYW";
export const CLIENT = "G" + "B".repeat(53) + "WYW";
export const FREELANCER = "G" + "C".repeat(53) + "WYW";

export const resolveJob: MockJob = {
  id: "CRESOLVE000000000000000000000000000000000000000000000000000000000001",
  client: CLIENT,
  freelancer: FREELANCER,
  arbiter: ARBITER,
  funded: true,
  milestones: [
    { index: 0, amount: "250000000", status: "Disputed" },
  ],
  tokenSymbol: "USDC",
  tokenDecimals: 7,
  role: "arbiter",
  latestEventType: "dispute_raised",
  latestEventAt: "2026-01-15T10:00:00Z",
  latestLedger: 3000000,
};
