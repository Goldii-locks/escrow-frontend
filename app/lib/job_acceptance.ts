/**
 * job_acceptance — the freelancer's and arbiter's job acceptance (#802).
 *
 * An escrow created through the factory requires both the freelancer
 * (`accept_job`) and the arbiter (`accept_arbiter`) to accept the job before
 * `mark_delivered`, `raise_dispute` or `resolve_dispute` are allowed. Until
 * both acceptances are recorded those calls revert with `NotAccepted`
 * (error 43).
 *
 * The contract keeps the two bits in a private `Acceptance` instance entry
 * that `get_escrow_state` does not expose. It does publish a
 * `JobAcceptedEvent { party, acceptance_mask }` under the `acceptjob` and
 * `acceptarb` topics, and the backend already indexes both event types and
 * serves them from `GET /api/jobs/:contractId/history`. Acceptance can only
 * happen in the first days of a job and the event carries the cumulative
 * mask, so the oldest page of the history is enough to rebuild the state.
 *
 * Backend response shape (current):
 *   { success: true, data: { events: [...], total, page, limit } }
 *   Each event: { eventType: "acceptjob"|"acceptarb"|..., data: { acceptance_mask: 3 } }
 *
 * Legacy response shape (still accepted for backwards compatibility):
 *   { success: true, events: [...] }
 *   Each event: { event_type: "acceptjob"|..., data_json: '{"acceptance_mask":3}' }
 */

import { z } from "zod";
import { BACKEND_URL } from "@/app/lib/transactions";
import { reportApiResponse } from "@/app/lib/errorReporter";

/** Acceptance bits as stored by the contract (`DataKey::Acceptance`). */
export const FREELANCER_ACCEPTANCE_BIT = 1;
export const ARBITER_ACCEPTANCE_BIT = 2;

/** Topics the contract publishes on acceptance (`symbol_short!` values). */
export const FREELANCER_ACCEPTANCE_EVENT = "acceptjob";
export const ARBITER_ACCEPTANCE_EVENT = "acceptarb";

/**
 * Event count read from the oldest history page. Acceptance is recorded before
 * any delivery can happen, so both events are inside the first few entries;
 * 100 is the backend's maximum page size and keeps this to one request.
 */
export const ACCEPTANCE_SCAN_LIMIT = 100;

export interface JobAcceptance {
  freelancerAccepted: boolean;
  arbiterAccepted: boolean;
}

// ---------------------------------------------------------------------------
// Zod schema for the backend history response
// ---------------------------------------------------------------------------

/**
 * Schema for one history event in the current backend response shape.
 * `eventType` is camelCase; `data` is the already-parsed payload object.
 * We also accept the legacy snake_case `event_type` and string `data_json`
 * fields so that old responses and test fixtures keep working.
 */
const HistoryEventSchema = z
  .object({
    // Current backend: camelCase
    eventType: z.string().optional(),
    // Legacy backend: snake_case
    event_type: z.string().optional(),
    // Current backend: already-parsed data object
    data: z.record(z.string(), z.unknown()).optional(),
    // Legacy backend: JSON string
    data_json: z.string().optional(),
  })
  .passthrough();

/**
 * Current backend shape: `{ success: true, data: { events: [...], ... } }`.
 * Also accepts the legacy flat shape `{ success: true, events: [...] }` via
 * the `legacyEvents` alternative so both code paths share the validator.
 */
const HistoryResponseSchema = z.union([
  // Current shape
  z.object({
    success: z.literal(true),
    data: z.object({
      events: z.array(HistoryEventSchema),
    }),
  }),
  // Legacy flat shape
  z.object({
    success: z.literal(true),
    events: z.array(HistoryEventSchema),
  }),
]);

type HistoryEvent = z.infer<typeof HistoryEventSchema>;

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Extracts the cumulative `acceptance_mask` from one history event.
 *
 * Supports both response shapes:
 *   - `data` (object) — current backend: mask is at `event.data.acceptance_mask`
 *   - `data_json` (string) — legacy backend: mask is parsed from the JSON string
 */
function maskFromEventData(event: HistoryEvent): number {
  // Current backend: `data` is an already-parsed object.
  if (isRecord(event.data)) {
    const value = event.data.acceptance_mask ?? event.data.acceptanceMask;
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }

  // Legacy backend: `data_json` is a JSON string.
  if (typeof event.data_json === "string") {
    try {
      const parsed: unknown = JSON.parse(event.data_json);
      if (isRecord(parsed)) {
        const value = parsed.acceptance_mask ?? parsed.acceptanceMask;
        if (typeof value === "number" && Number.isFinite(value)) return value;
      }
    } catch {
      // Malformed JSON: ignore and fall through to 0.
    }
  }

  return 0;
}

/**
 * Returns the normalised event type string from an event record.
 * Accepts both the current `eventType` (camelCase) and the legacy
 * `event_type` (snake_case) field names.
 */
function eventTypeName(event: HistoryEvent): string {
  // Prefer the current camelCase field; fall back to the legacy one.
  const raw = event.eventType ?? event.event_type;
  return typeof raw === "string" ? raw : "";
}

/** The subset of an indexed history event this module reads. */
export interface AcceptanceEventLike {
  /** Current backend: camelCase event type. */
  eventType?: unknown;
  /** Legacy backend: snake_case event type. */
  event_type?: unknown;
  /** Current backend: already-parsed data object. */
  data?: unknown;
  /** Legacy backend: JSON string. */
  data_json?: unknown;
}

/**
 * Rebuilds the acceptance state from indexed history events. Accepts both the
 * current backend shape (`eventType` + parsed `data`) and the legacy shape
 * (`event_type` + `data_json` string). The event type and the cumulative
 * `acceptance_mask` payload are both honoured.
 */
export function acceptanceFromEvents(events: readonly AcceptanceEventLike[]): JobAcceptance {
  let mask = 0;
  for (const rawEvent of events) {
    // Cast to the richer internal type; extra fields are harmless.
    const event = rawEvent as HistoryEvent;
    const type = eventTypeName(event);
    if (type === FREELANCER_ACCEPTANCE_EVENT) mask |= FREELANCER_ACCEPTANCE_BIT;
    if (type === ARBITER_ACCEPTANCE_EVENT) mask |= ARBITER_ACCEPTANCE_BIT;
    mask |= maskFromEventData(event);
  }
  return {
    freelancerAccepted: (mask & FREELANCER_ACCEPTANCE_BIT) !== 0,
    arbiterAccepted: (mask & ARBITER_ACCEPTANCE_BIT) !== 0,
  };
}

/**
 * Acceptance never moves backwards on-chain, so a later read can only add
 * bits. Merging keeps a successful acceptance visible while the indexer (or
 * the history cache) is still catching up.
 */
export function mergeAcceptance(
  previous: JobAcceptance | null | undefined,
  next: JobAcceptance | null
): JobAcceptance | null {
  if (!previous) return next;
  if (!next) return previous;
  return {
    freelancerAccepted: previous.freelancerAccepted || next.freelancerAccepted,
    arbiterAccepted: previous.arbiterAccepted || next.arbiterAccepted,
  };
}

/** True once both parties have accepted; the contract's `require_accepted`. */
export function isJobAccepted(acceptance: JobAcceptance | null | undefined): boolean {
  return !!acceptance && acceptance.freelancerAccepted && acceptance.arbiterAccepted;
}

/**
 * Why delivery and dispute actions are blocked, or `null` when they are not.
 * `null` acceptance means the state could not be read: callers must not block
 * on it, or a backend hiccup would make an accepted job undeliverable.
 */
export function acceptanceBlockedMessage(
  acceptance: JobAcceptance | null | undefined
): string | null {
  if (!acceptance) return null;
  if (isJobAccepted(acceptance)) return null;
  if (!acceptance.freelancerAccepted && !acceptance.arbiterAccepted) {
    return "Waiting for the freelancer and the arbiter to accept";
  }
  if (!acceptance.arbiterAccepted) return "Waiting for the arbiter to accept";
  return "Waiting for the freelancer to accept";
}

// ---------------------------------------------------------------------------
// Pagination fallback
// ---------------------------------------------------------------------------

/**
 * When a job has more than `ACCEPTANCE_SCAN_LIMIT` events (meaning the
 * oldest page may not contain the acceptance events), extract the latest
 * known cumulative `acceptance_mask` from the first visible acceptance event
 * on the returned page. If none is found, return `null` so the caller keeps
 * the accept buttons visible rather than wrongly reporting "not-accepted".
 *
 * This is used when `total > ACCEPTANCE_SCAN_LIMIT` and the initial page
 * scan produced `{ freelancerAccepted: false, arbiterAccepted: false }`.
 */
function fallbackAcceptanceFromPage(
  events: readonly HistoryEvent[],
  total: number
): JobAcceptance | null {
  if (total <= ACCEPTANCE_SCAN_LIMIT) return null;

  // Look for any acceptance event carrying a mask — these only appear after
  // acceptance has occurred, so if the mask is non-zero both bits it records
  // are definitively set.
  for (const event of events) {
    const mask = maskFromEventData(event);
    if (mask !== 0) {
      return {
        freelancerAccepted: (mask & FREELANCER_ACCEPTANCE_BIT) !== 0,
        arbiterAccepted: (mask & ARBITER_ACCEPTANCE_BIT) !== 0,
      };
    }
    const type = eventTypeName(event);
    if (type === FREELANCER_ACCEPTANCE_EVENT || type === ARBITER_ACCEPTANCE_EVENT) {
      // Event type is present but no mask — at minimum this bit is set.
      const bit =
        type === FREELANCER_ACCEPTANCE_EVENT ? FREELANCER_ACCEPTANCE_BIT : ARBITER_ACCEPTANCE_BIT;
      return {
        freelancerAccepted: (bit & FREELANCER_ACCEPTANCE_BIT) !== 0,
        arbiterAccepted: (bit & ARBITER_ACCEPTANCE_BIT) !== 0,
      };
    }
  }

  // No acceptance evidence on this page and history is truncated: return null
  // so callers keep accept buttons enabled rather than falsely reporting
  // "not-accepted".
  return null;
}

// ---------------------------------------------------------------------------
// Fetch
// ---------------------------------------------------------------------------

/**
 * Reads the acceptance state from the job's indexed history.
 *
 * Supports both the current backend response shape
 * (`{ success, data: { events } }`) and the legacy flat shape
 * (`{ success, events }`).
 *
 * When the history has more than `ACCEPTANCE_SCAN_LIMIT` events and no
 * acceptance is found on the returned page, falls back to the cumulative mask
 * carried by the newest acceptance event on the page, or returns `null` so the
 * caller keeps the accept buttons available rather than wrongly reporting
 * "not-accepted".
 *
 * Returns `null` when the backend is unreachable or answers with an unexpected
 * shape. Aborts are re-thrown so callers can tell intentional cancellation from
 * a failed read.
 */
export async function fetchJobAcceptance(
  contractId: string,
  options?: { signal?: AbortSignal }
): Promise<JobAcceptance | null> {
  try {
    const res = await fetch(
      `${BACKEND_URL}/api/jobs/${encodeURIComponent(contractId)}/history?page=1&limit=${ACCEPTANCE_SCAN_LIMIT}`,
      { signal: options?.signal }
    );

    reportApiResponse(res, "/api/jobs/:contractId/history");

    if (!res.ok) return null;

    const payload: unknown = await res.json();
    const parsed = HistoryResponseSchema.safeParse(payload);
    if (!parsed.success) return null;

    // Unwrap events and total from either the current or legacy response shape.
    let events: HistoryEvent[];
    let total: number;

    if ("data" in parsed.data) {
      // Current shape: { success: true, data: { events, ... } }
      events = parsed.data.data.events;
      // `total` may be at top level or in data; default to events.length if absent.
      const raw = payload as Record<string, unknown>;
      const rawData = isRecord(raw.data) ? raw.data : {};
      total =
        typeof rawData.total === "number"
          ? rawData.total
          : typeof raw.total === "number"
            ? raw.total
            : events.length;
    } else {
      // Legacy shape: { success: true, events, total?, ... }
      events = (parsed.data as { events: HistoryEvent[] }).events;
      const raw = payload as Record<string, unknown>;
      total = typeof raw.total === "number" ? raw.total : events.length;
    }

    const result = acceptanceFromEvents(events);

    // If the history is paginated and the initial scan found nothing, try to
    // recover from any mask carried on the visible page rather than reporting
    // a false "not-accepted".
    if (!result.freelancerAccepted && !result.arbiterAccepted && total > ACCEPTANCE_SCAN_LIMIT) {
      return fallbackAcceptanceFromPage(events, total);
    }

    return result;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
    return null;
  }
}
