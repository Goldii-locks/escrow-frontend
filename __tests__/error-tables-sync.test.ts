/**
 * Guards against ERROR_MESSAGES / FACTORY_ERROR_MESSAGES drifting from the
 * contracts' `Error` enums (#1041).
 *
 * Neither enum is vendored or published as generated TS bindings into this
 * frontend repo, so this can't parse the real Rust source — there is no
 * automatic cross-repo source of truth to read here. Instead it enforces the
 * two things that previously drifted silently: every code up to the
 * manually-maintained `MAX_*_ERROR_CODE` constant must have a real message,
 * and no entry may be left over above that bound (a stale/renumbered code).
 * See CONTRIBUTING.md "Error code source of truth".
 */
import { describe, expect, it } from "vitest";
import {
  ERROR_MESSAGES,
  FACTORY_ERROR_MESSAGES,
  MAX_ESCROW_ERROR_CODE,
  MAX_FACTORY_ERROR_CODE,
} from "@/app/lib/errors";

/** Generic fallback text `formatTxError` uses for an unmapped code — a real
 * message must never equal or contain this shape. */
const PLACEHOLDER_PATTERN = /\(error code\s*\d*\)/i;

function assertFullCoverage(table: Record<number, string>, max: number, label: string) {
  for (let code = 1; code <= max; code += 1) {
    expect(table[code], `${label} is missing a message for code ${code}`).toBeTypeOf("string");
    expect(table[code]!.length, `${label} has an empty message for code ${code}`).toBeGreaterThan(
      0
    );
    expect(table[code], `${label} code ${code} still uses the generic placeholder`).not.toMatch(
      PLACEHOLDER_PATTERN
    );
  }

  const keys = Object.keys(table)
    .map(Number)
    .sort((a, b) => a - b);
  expect(keys, `${label} has a stale entry outside 1..${max}`).toEqual(
    Array.from({ length: max }, (_, i) => i + 1)
  );
}

describe("ERROR_MESSAGES / FACTORY_ERROR_MESSAGES stay in sync with MAX_*_ERROR_CODE (#1041)", () => {
  it("ERROR_MESSAGES has a real message for every code 1..MAX_ESCROW_ERROR_CODE, and nothing beyond it", () => {
    assertFullCoverage(ERROR_MESSAGES, MAX_ESCROW_ERROR_CODE, "ERROR_MESSAGES");
  });

  it("FACTORY_ERROR_MESSAGES has a real message for every code 1..MAX_FACTORY_ERROR_CODE, and nothing beyond it", () => {
    assertFullCoverage(FACTORY_ERROR_MESSAGES, MAX_FACTORY_ERROR_CODE, "FACTORY_ERROR_MESSAGES");
  });

  it("would fail if MAX_ESCROW_ERROR_CODE were bumped without adding the new code's message", () => {
    // Simulates the drift this check exists to catch: the contract enum
    // grows by one variant but the frontend table isn't updated yet.
    const staleTable = { ...ERROR_MESSAGES };
    const simulatedNewMax = MAX_ESCROW_ERROR_CODE + 1;
    expect(() => assertFullCoverage(staleTable, simulatedNewMax, "ERROR_MESSAGES")).toThrow();
  });
});
