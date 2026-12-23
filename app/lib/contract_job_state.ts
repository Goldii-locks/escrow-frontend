/**
 * contract_job_state — reads job state directly from the escrow contract.
 *
 * Used as a fallback when the indexer is behind or the backend's
 * `/api/jobs/:id` endpoint fails (#895). Calls the same `/api/jobs/query`
 * route that `admin.ts` uses, so no new backend surface is needed.
 *
 * The returned `Job` is flagged with `contractFallback: true` by convention
 * (the `Job` schema passes unknown fields through); callers check that flag to
 * show "Live from the contract; history may be delayed".
 *
 * On-chain quirks normalized here (not in api_schemas.ts):
 *
 *   • milestone.status arrives as a one-element array from the contract XDR
 *     decoder, e.g. `["Delivered"]` → mapped to `"Delivered"`.
 *   • amount, releasedAmount, autoReleaseSeconds, deliveredAt arrive as
 *     decimal strings from the i128/u64 decoder; MilestoneSchema already
 *     accepts strings for amount/releasedAmount. autoReleaseSeconds and
 *     deliveredAt are coerced to numbers when present.
 */

import { z } from "zod";
import { BACKEND_URL } from "@/app/lib/transactions";
import { createRpcServer } from "@/app/lib/config";
import { type Job, type Milestone } from "@/app/lib/api_schemas";

// ---------------------------------------------------------------------------
// Local raw-milestone schema
// ---------------------------------------------------------------------------
//
// The contract's XDR decoder emits milestone status as a one-element array
// (e.g. `["Delivered"]`) and numeric fields (autoReleaseSeconds, deliveredAt,
// releasedAmount) as decimal strings. MilestoneSchema in api_schemas.ts
// requires `status: z.string()` and numeric types for those fields, so it
// rejects the raw contract payload. We parse here with a looser schema that
// accepts both encodings, then normalise before returning the Job so the rest
// of the app always sees clean Milestone values.
//
// This schema is intentionally NOT exported and NOT added to api_schemas.ts;
// it exists only as a parse-step shim for the contract query path.

const RawMilestoneSchema = z
  .object({
    index: z.number().int().nonnegative(),
    amount: z.string(),
    // Contract sends ["Delivered"] (one-element array) or "Delivered" (string).
    status: z.union([z.string(), z.array(z.string())]),
    // releasedAmount may arrive as a decimal string from i128 decoder.
    releasedAmount: z.union([z.string(), z.number()]).optional(),
    // These arrive as decimal strings from u64 decoder.
    deliveredAt: z.union([z.number(), z.string()]).nullish(),
    autoReleaseSeconds: z.union([z.number(), z.string()]).nullish(),
    extensionSeconds: z.union([z.number(), z.string()]).nullish(),
    funded: z.boolean().optional(),
    dueAt: z.union([z.number(), z.string()]).nullish().optional(),
  })
  .passthrough();

type RawMilestone = z.infer<typeof RawMilestoneSchema>;

/** Local escrow-state response schema that accepts the raw contract payload. */
const RawEscrowStateResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    result: z.object({
      admin: z.string().optional(),
      job: z
        .object({
          client: z.string().optional(),
          freelancer: z.string().optional(),
          arbiter: z.string().optional(),
          funded: z.boolean().optional(),
          token: z.string().optional(),
          tokenSymbol: z.string().optional(),
          tokenDecimals: z.number().finite().optional(),
          milestones: z.array(RawMilestoneSchema).optional(),
        })
        .passthrough(),
    }),
  }),
});

/** Ledgers older than this threshold trigger the contract fallback (#895). */
export const STALE_LEDGER_THRESHOLD = 150;

// ---------------------------------------------------------------------------
// Normalization helpers
// ---------------------------------------------------------------------------

/**
 * Normalizes a milestone status value that arrives from the on-chain XDR
 * decoder as a one-element array (e.g. `["Delivered"]`) to a plain string
 * (`"Delivered"`). Already-string values pass through unchanged.
 */
function normalizeStatus(raw: unknown): string {
  if (Array.isArray(raw) && raw.length > 0 && typeof raw[0] === "string") {
    return raw[0];
  }
  if (typeof raw === "string") return raw;
  return "";
}

/**
 * Coerces a decimal string or number to a number, returning 0 on failure.
 * Used for numeric fields that the contract encoder emits as strings.
 */
function toNumber(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Normalizes a raw milestone from the contract query response into the
 * `Milestone` shape the dashboard expects. Handles:
 *   - `status` as `["Pending"]` or `"Pending"`
 *   - `amount`/`releasedAmount` as decimal strings (`"1000000000"`)
 *   - `autoReleaseSeconds`/`deliveredAt` as decimal strings or numbers
 */
function normalizeMilestone(raw: RawMilestone): Milestone {
  return {
    ...(raw as unknown as Milestone),
    status: normalizeStatus(raw.status),
    // amount is already a string; releasedAmount may arrive as a string too.
    releasedAmount:
      raw.releasedAmount != null ? String(raw.releasedAmount) : raw.releasedAmount,
    // autoReleaseSeconds and deliveredAt arrive as strings from the contract.
    autoReleaseSeconds:
      raw.autoReleaseSeconds != null
        ? (toNumber(raw.autoReleaseSeconds) ?? undefined)
        : raw.autoReleaseSeconds ?? undefined,
    deliveredAt:
      raw.deliveredAt != null
        ? (toNumber(raw.deliveredAt) ?? undefined)
        : raw.deliveredAt ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// fetchJobStateFromContract
// ---------------------------------------------------------------------------

/**
 * Fetches `get_escrow_state` for `contractId` via the backend's read-only
 * query route and maps the result to a `Job`.
 *
 * Returns `null` when:
 *   - The backend responds with a non-2xx status (e.g. `400 { success: false,
 *     error: "Unsupported query method" }`), so the stale-index banner remains
 *     visible rather than silently rendering empty state.
 *   - The response body does not match `EscrowStateResponseSchema`.
 *   - A network error occurs.
 *
 * Re-throws `AbortError` so callers can detect intentional cancellation.
 */
export async function fetchJobStateFromContract(
  contractId: string,
  options?: { signal?: AbortSignal }
): Promise<Job | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/jobs/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contractId, method: "get_escrow_state" }),
      signal: options?.signal,
    });

    if (!res.ok) return null;

    const rawData: unknown = await res.json();
    const parsed = RawEscrowStateResponseSchema.safeParse(rawData);
    if (!parsed.success) return null;

    const { job, admin } = parsed.data.data.result;

    // Normalize milestones: status may arrive as a one-element array from the
    // contract XDR decoder; numeric string fields are coerced where needed.
    const milestones = (job.milestones ?? []).map(normalizeMilestone);

    const contractJob: Job = {
      id: contractId,
      client: job.client ?? "",
      freelancer: job.freelancer ?? "",
      arbiter: job.arbiter ?? "",
      admin: admin ?? undefined,
      funded: job.funded ?? false,
      milestones,
      token: job.token,
      tokenSymbol: job.tokenSymbol,
      tokenDecimals: job.tokenDecimals,
      // Mark this record so the UI can show the "live from contract" banner.
      contractFallback: true,
    } as Job & { contractFallback: boolean };

    return contractJob;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
    return null;
  }
}

// ---------------------------------------------------------------------------
// isIndexerStale
// ---------------------------------------------------------------------------

/**
 * Returns `true` when `latestLedger` is defined and more than
 * `STALE_LEDGER_THRESHOLD` ledgers behind `currentLedger`.
 *
 * Both values come from the backend: `currentLedger` is the RPC tip the
 * backend knows about; `latestLedger` is the last ledger the indexer has
 * processed for this job.
 */
export function isIndexerStale(
  latestLedger: number | undefined,
  currentLedger: number | undefined
): boolean {
  if (latestLedger === undefined || currentLedger === undefined) return false;
  return currentLedger - latestLedger > STALE_LEDGER_THRESHOLD;
}

// ---------------------------------------------------------------------------
// fetchCurrentLedger
// ---------------------------------------------------------------------------

/**
 * Fetches the current ledger sequence (tip) directly from the Soroban RPC
 * node. Used by the dashboard to compare against the job's `latestLedger`
 * when deciding whether the indexer is stale (#1034).
 *
 * Returns `undefined` on any error so callers can degrade gracefully rather
 * than blocking the UI.
 */
export async function fetchCurrentLedger(options?: {
  signal?: AbortSignal;
}): Promise<number | undefined> {
  try {
    const server = await createRpcServer();
    if (options?.signal?.aborted) return undefined;
    const result = await server.getLatestLedger();
    const seq = result.sequence;
    return typeof seq === "number" && Number.isFinite(seq) ? seq : undefined;
  } catch {
    return undefined;
  }
}
