import { StrKey } from "@stellar/stellar-sdk";
import type { MockRoute } from "../support/mockApi";
import { TEST_ADDRESS } from "../support/mockWallet";

/**
 * Response bodies copied from the shapes escrow-backend sends today
 * (`sendSuccess` → `{ success: true, data }`, `sendError` → `{ success: false, error }`).
 * Flow tests build on these and override what they need.
 */

export const JOB_ID = StrKey.encodeContract(Buffer.alloc(32, 2));
export const FREELANCER = "GDWUSKGGFDI4FRXK5EBTRECZSVQSSWJHHJOGH6JWG3AUMFFMQ435DIAG";

/** One row of `GET /api/jobs/by-wallet/:address` (backend `JobSummary`). */
export const jobSummary = {
  contract_id: JOB_ID,
  role: "client",
  milestone_count: 2,
  latest_event_type: "JobCreated",
  latest_ledger: 1000,
  latest_timestamp: 1765700000,
};

/** `data` of `GET /api/jobs/:contractId`. */
export const jobDetail = {
  id: JOB_ID,
  client: TEST_ADDRESS,
  freelancer: FREELANCER,
  arbiter: "",
  funded: false,
  milestones: [
    { index: 0, amount: "1000000000", status: "Pending" },
    { index: 1, amount: "2000000000", status: "Pending" },
  ],
};

/** Routes that render the dashboard with one unfunded job for the test wallet. */
export function dashboardRoutes(): MockRoute[] {
  return [
    {
      path: `/api/jobs/by-wallet/${TEST_ADDRESS}`,
      respond: {
        json: { success: true, data: { jobs: [jobSummary], total: 1, page: 1, limit: 5 } },
      },
    },
    { path: `/api/jobs/${JOB_ID}`, respond: { json: { success: true, data: jobDetail } } },
    {
      path: `/api/jobs/${JOB_ID}/history`,
      respond: {
        json: { success: true, data: { events: [], page: 1, limit: 10, nextCursor: null } },
      },
    },
    {
      // The backend's read-only query route rejects get_escrow_state today
      // (`Unsupported query method`); the admin check and the stale-indexer
      // fallback both call it.
      method: "POST",
      path: "/api/jobs/query",
      respond: { status: 400, json: { success: false, error: "Unsupported query method" } },
    },
  ];
}
