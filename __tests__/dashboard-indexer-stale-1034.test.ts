/**
 * Tests for issue #1034: dashboard fetchJobDetails must pass the real RPC tip
 * to isIndexerStale instead of a literal `undefined`, so the contract fallback
 * is reachable.
 *
 * Verifies:
 *  - fetchCurrentLedger returns the sequence number from getLatestLedger.
 *  - fetchCurrentLedger returns undefined on RPC errors (graceful degradation).
 *  - isIndexerStale correctly detects a stale indexed ledger relative to the tip.
 *  - No call site in app/ passes a literal undefined as the second argument.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchCurrentLedger,
  isIndexerStale,
  STALE_LEDGER_THRESHOLD,
} from "@/app/lib/contract_job_state";

// ── Module-level mock — behaviour is controlled per-test via mockGetLatestLedger ──

const mockGetLatestLedger = vi.fn();

vi.mock("@/app/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/config")>()),
  createRpcServer: async () => ({
    getLatestLedger: mockGetLatestLedger,
  }),
}));

afterEach(() => {
  vi.clearAllMocks();
});

// ── fetchCurrentLedger ────────────────────────────────────────────────────

describe("fetchCurrentLedger (#1034)", () => {
  it("returns the sequence number from the RPC server", async () => {
    mockGetLatestLedger.mockResolvedValue({ sequence: 42_000 });

    const seq = await fetchCurrentLedger();
    expect(seq).toBe(42_000);
  });

  it("returns undefined when getLatestLedger throws", async () => {
    mockGetLatestLedger.mockRejectedValue(new Error("RPC offline"));

    const seq = await fetchCurrentLedger();
    expect(seq).toBeUndefined();
  });

  it("returns undefined when getLatestLedger returns a non-numeric sequence", async () => {
    mockGetLatestLedger.mockResolvedValue({ sequence: "not-a-number" });

    const seq = await fetchCurrentLedger();
    expect(seq).toBeUndefined();
  });
});

// ── isIndexerStale + currentLedger integration ────────────────────────────

describe("isIndexerStale with real currentLedger (#1034)", () => {
  it("triggers contract fallback when indexed ledger is more than threshold behind the tip", () => {
    const tip = 5_000;
    const staleIndexed = tip - STALE_LEDGER_THRESHOLD - 1; // just past the threshold
    expect(isIndexerStale(staleIndexed, tip)).toBe(true);
  });

  it("does not trigger fallback when the indexed ledger is within the threshold", () => {
    const tip = 5_000;
    const freshIndexed = tip - STALE_LEDGER_THRESHOLD;
    expect(isIndexerStale(freshIndexed, tip)).toBe(false);
  });

  it("does not trigger fallback when currentLedger is undefined (RPC unavailable)", () => {
    // fetchCurrentLedger degrades to undefined — the guard must not throw.
    expect(isIndexerStale(4_000, undefined)).toBe(false);
  });
});

// ── Static grep: no literal undefined as second argument ──────────────────

describe("No isIndexerStale(…, undefined) call in app/", () => {
  it("app source does not pass a literal undefined as the second argument", async () => {
    const { readFileSync, readdirSync, statSync } = await import("fs");
    const { join, resolve } = await import("path");

    // Walk app/ recursively and collect all .ts/.tsx files.
    function walk(dir: string): string[] {
      return readdirSync(dir).flatMap((entry) => {
        const full = join(dir, entry);
        const stat = statSync(full);
        if (stat.isDirectory()) return walk(full);
        if (/\.(ts|tsx)$/.test(entry)) return [full];
        return [];
      });
    }

    const appDir = resolve(process.cwd(), "app");
    const files = walk(appDir);

    const pattern = /isIndexerStale\s*\([^)]*,\s*undefined\s*\)/;

    const offenders = files.filter((file) => {
      const content = readFileSync(file, "utf-8");
      return pattern.test(content);
    });

    expect(offenders).toEqual([]);
  });
});
