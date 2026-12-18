/**
 * arbiters — shapes and parsing for `GET /api/arbiters` (backend #1175,
 * frontend #1109).
 *
 * The backend endpoint is proposed as:
 *
 *   GET /api/arbiters?limit=20&cursor=
 *   → { success: true, data: { arbiters: [{ address, jobs, disputesRaised,
 *        disputesResolved, splits, lastActiveAt }], nextCursor } }
 *
 * ordered by `disputesResolved` descending, then address. Until it lands the
 * parser also tolerates a bare array / top-level `arbiters` list and
 * snake_case field names, so a shape drift fails soft (missing counts read
 * as 0) instead of breaking the directory page.
 */

import { formatRelativeTime } from "@/app/lib/job_list_summary";

export interface ArbiterSummary {
  address: string;
  jobs: number;
  disputesRaised: number;
  disputesResolved: number;
  splits: number;
  /** Epoch seconds of the arbiter's last indexed activity, when known. */
  lastActiveAt: number | null;
}

export interface ArbitersPage {
  arbiters: ArbiterSummary[];
  nextCursor: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function pickString(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return null;
}

function pickCount(record: Record<string, unknown>, keys: string[]): number {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return 0;
}

function pickTimestamp(record: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return null;
}

/** Normalizes one arbiter row; rows without an address are dropped. */
export function normalizeArbiter(raw: unknown): ArbiterSummary | null {
  const record = asRecord(raw);
  if (!record) return null;
  const address = pickString(record, ["address"]);
  if (!address) return null;
  return {
    address,
    jobs: pickCount(record, ["jobs", "jobCount", "job_count"]),
    disputesRaised: pickCount(record, [
      "disputesRaised",
      "disputes_raised",
      "disputesRaisedCount",
    ]),
    disputesResolved: pickCount(record, [
      "disputesResolved",
      "disputes_resolved",
      "disputesResolvedCount",
    ]),
    splits: pickCount(record, ["splits", "splitCount", "split_count"]),
    lastActiveAt: pickTimestamp(record, [
      "lastActiveAt",
      "last_active_at",
      "lastActive",
      "lastActiveAtSeconds",
    ]),
  };
}

/**
 * Parses one page of `GET /api/arbiters`. Throws when the envelope reports
 * failure (`{ success: false, error }`) so callers can show their error state.
 */
export function parseArbitersResponse(payload: unknown): ArbitersPage {
  const record = asRecord(payload);
  if (record?.success === false) {
    const message =
      typeof record.error === "string" && record.error
        ? record.error
        : "Failed to load arbiters";
    throw new Error(message);
  }

  const data = asRecord(record?.data);
  const listCandidate =
    (Array.isArray(record?.data) ? record.data : undefined) ??
    data?.arbiters ??
    record?.arbiters;
  const arbiters = Array.isArray(listCandidate)
    ? listCandidate
        .map(normalizeArbiter)
        .filter((arbiter): arbiter is ArbiterSummary => arbiter !== null)
    : [];

  const cursorCandidate = data?.nextCursor ?? record?.nextCursor;
  return {
    arbiters,
    nextCursor: typeof cursorCandidate === "string" && cursorCandidate ? cursorCandidate : null,
  };
}

/** Human "last active" label: relative when known, otherwise "Unknown". */
export function formatLastActive(lastActiveAt: number | null, now: number = Date.now()): string {
  if (lastActiveAt === null) return "Unknown";
  return formatRelativeTime(lastActiveAt, now) ?? "Unknown";
}
