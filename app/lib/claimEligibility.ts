/**
 * claimEligibility — Pure helpers for determining whether a milestone can be
 * claimed, centred on the auto-release deadline computation.
 */

import { BACKEND_URL } from "@/app/lib/transactions";

/**
 * Convert a deliveredAt value (epoch seconds or milliseconds, or an ISO
 * string) into epoch milliseconds. Values below 1e12 are treated as seconds
 * and multiplied by 1000; values at or above 1e12 are already milliseconds.
 * ISO strings are parsed with Date.parse.
 */
function toEpochMs(value: number | string): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    return value < 1e12 ? value * 1000 : value;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Compute the absolute auto-release deadline in epoch milliseconds for a
 * milestone, given when it was delivered and how many seconds after delivery
 * the funds auto-release.
 *
 * Returns null when:
 * - `deliveredAt` is missing, null, undefined, or non-positive
 * - `autoReleaseSeconds` is negative or non-finite
 *
 * Accepts `deliveredAt` as epoch seconds (values < 1e12) or milliseconds
 * (values >= 1e12), or as an ISO 8601 string.
 *
 * An optional `extensionSeconds` is added when it is a finite number;
 * non-finite extensions are ignored.
 */
export function computeAutoReleaseDeadlineMs(
  deliveredAt: number | string | null | undefined,
  autoReleaseSeconds: number,
  extensionSeconds?: number | null,
): number | null {
  if (deliveredAt === null || deliveredAt === undefined) return null;

  const deliveredMs = toEpochMs(deliveredAt);
  if (deliveredMs === null) return null;

  if (!Number.isFinite(autoReleaseSeconds) || autoReleaseSeconds < 0) return null;

  let deadlineMs = deliveredMs + autoReleaseSeconds * 1000;

  if (
    extensionSeconds !== undefined &&
    extensionSeconds !== null &&
    Number.isFinite(extensionSeconds)
  ) {
    deadlineMs += extensionSeconds * 1000;
  }

  return deadlineMs;
}
