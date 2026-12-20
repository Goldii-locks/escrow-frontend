/**
 * arbiter_fee — Pure helpers for reading and validating the arbiter fee
 * basis points from the backend.
 */

import { BACKEND_URL } from "@/app/lib/transactions";

/** Maximum allowed arbiter fee in basis points (10000 bps = 100%). */
export const MAX_ARBITER_FEE_BPS = 10_000;

const LOG_PREFIX = "[arbiter_fee]";

/**
 * Read the arbiter fee in basis points from the backend.
 *
 * Endpoint: GET `${BACKEND_URL}/api/arbiter_fee`
 *
 * The response body carries `get_arbiter_fee_bps` as either a bigint or a
 * number. It is converted to a number and validated: non-integer values and
 * values above MAX_ARBITER_FEE_BPS return null. Any thrown read error
 * returns null and logs once.
 */
export async function fetchArbiterFeeBps(): Promise<number | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/arbiter_fee`);
    if (!res.ok) {
      console.warn(`${LOG_PREFIX} read failed: HTTP ${res.status}`);
      return null;
    }

    const body = await res.json();
    const raw = body.get_arbiter_fee_bps;

    let value: number;
    if (typeof raw === "bigint") {
      value = Number(raw);
    } else if (typeof raw === "number") {
      value = raw;
    } else {
      console.warn(`${LOG_PREFIX} invalid fee value: ${String(raw)}`);
      return null;
    }

    if (!Number.isInteger(value) || value > MAX_ARBITER_FEE_BPS) {
      console.warn(`${LOG_PREFIX} fee out of range: ${value}`);
      return null;
    }

    return value;
  } catch (err) {
    console.error(`${LOG_PREFIX} read error`, err);
    return null;
  }
}
