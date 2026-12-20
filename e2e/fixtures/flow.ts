import type { MockRoute } from "../support/mockApi";
import { TEST_ADDRESS } from "../support/mockWallet";
import { accountAddress, contractAddress } from "../support/txFlow";

export type Role = "client" | "freelancer" | "arbiter";

export interface FlowMilestone {
  amount: string;
  status: string;
  [key: string]: unknown;
}

export interface FlowJob {
  id: string;
  role: Role;
  client: string;
  freelancer: string;
  arbiter: string;
  summary: Record<string, unknown>;
  detail: Record<string, unknown>;
}

export const TOKEN_ID = contractAddress(9);
export const OTHER_PARTY = accountAddress(21);
export const THIRD_PARTY = accountAddress(22);

/**
 * A job in the backend's response shapes. The mock wallet's address plays
 * `role`; the other two parties get fixed unfunded addresses.
 */
export function flowJob(opts: {
  seed: number;
  role: Role;
  funded?: boolean;
  milestones: FlowMilestone[];
  detail?: Record<string, unknown>;
}): FlowJob {
  const id = contractAddress(opts.seed);
  const client = opts.role === "client" ? TEST_ADDRESS : OTHER_PARTY;
  const freelancer = opts.role === "freelancer" ? TEST_ADDRESS : OTHER_PARTY;
  const arbiter = opts.role === "arbiter" ? TEST_ADDRESS : THIRD_PARTY;
  return {
    id,
    role: opts.role,
    client,
    freelancer,
    arbiter,
    summary: {
      contract_id: id,
      role: opts.role,
      milestone_count: opts.milestones.length,
      latest_event_type: "JobCreated",
      latest_ledger: 1000,
      latest_timestamp: 1765700000,
    },
    detail: {
      id,
      client,
      freelancer,
      arbiter,
      funded: opts.funded ?? true,
      token: TOKEN_ID,
      tokenSymbol: "USDC",
      tokenDecimals: 7,
      milestones: opts.milestones.map((m, index) => ({ index, ...m })),
      ...opts.detail,
    },
  };
}

/** Routes that render the dashboard with `jobs` for the mock wallet. */
export function flowRoutes(jobs: FlowJob[]): MockRoute[] {
  const routes: MockRoute[] = [
    {
      path: `/api/jobs/by-wallet/${TEST_ADDRESS}`,
      respond: {
        json: {
          success: true,
          data: { jobs: jobs.map((j) => j.summary), total: jobs.length, page: 1, limit: 5 },
        },
      },
    },
    {
      method: "POST",
      path: "/api/jobs/query",
      respond: { status: 400, json: { success: false, error: "Unsupported query method" } },
    },
  ];
  for (const job of jobs) {
    routes.push(
      { path: `/api/jobs/${job.id}`, respond: { json: { success: true, data: job.detail } } },
      {
        path: `/api/jobs/${job.id}/history`,
        respond: {
          json: { success: true, data: { events: [], page: 1, limit: 10, nextCursor: null } },
        },
      }
    );
  }
  return routes;
}
