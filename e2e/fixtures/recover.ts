/**
 * Fixture for #1133 — recover funds as the client with the refund panel.
 *
 * An unaccepted job past its window and an overdue milestone.
 * The client can call withdraw_unaccepted and reclaim_overdue.
 */

import type { MockJob } from "../support/mockApi";

export const CLIENT = "G" + "A".repeat(53) + "WYW";
export const FREELANCER = "G" + "B".repeat(53) + "WYW";
export const ARBITER = "G" + "C".repeat(53) + "WYW";

export const recoverJob: MockJob = {
  id: "CRECOVER00000000000000000000000000000000000000000000000000000000001",
  client: CLIENT,
  freelancer: FREELANCER,
  arbiter: ARBITER,
  funded: false, // unaccepted job
  milestones: [
    { index: 0, amount: "250000000", status: "Pending" },
  ],
  tokenSymbol: "USDC",
  tokenDecimals: 7,
  role: "client",
  latestEventType: "created",
  latestEventAt: "2026-01-01T10:00:00Z", // old enough to be past window
  latestLedger: 2000000,
};

export const recoverJobOverdue: MockJob = {
  id: "CRECOVER00000000000000000000000000000000000000000000000000000000002",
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
  latestEventAt: "2026-01-01T10:00:00Z", // overdue
  latestLedger: 2000000,
};
