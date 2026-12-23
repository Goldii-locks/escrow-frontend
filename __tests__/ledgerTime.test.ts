import { describe, it, expect, afterEach, vi } from "vitest";
import {
  setLedgerOffsetMs,
  getLedgerOffsetMs,
  computeLedgerOffsetMs,
  ledgerNowMs,
  fetchLatestLedgerCloseTimeSec,
  syncLedgerOffset,
} from "@/app/lib/ledgerTime";

/** Stubs the JSON-RPC fetch with per-method result payloads. */
function stubRpc(results: Record<string, unknown>): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (_url: string, init?: { body?: string; signal?: AbortSignal }) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { method?: string; params?: unknown };
    return {
      ok: true,
      status: 200,
      json: async () => ({ result: results[String(body.method)] ?? results["*"] }),
    };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  setLedgerOffsetMs(0);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ledger offset state", () => {
  it("stores and returns the offset, and ledgerNowMs applies it", () => {
    expect(getLedgerOffsetMs()).toBe(0);
    setLedgerOffsetMs(computeLedgerOffsetMs(1_700_000_010, 1_700_000_000_000));
    expect(getLedgerOffsetMs()).toBe(10_000);
    expect(ledgerNowMs(1_700_000_000_000)).toBe(1_700_000_010_000);
  });

  it("resets a non-finite offset to zero", () => {
    setLedgerOffsetMs(5_000);
    setLedgerOffsetMs(Number.NaN);
    expect(getLedgerOffsetMs()).toBe(0);
    expect(ledgerNowMs(1_000)).toBe(1_000);
  });
});

describe("fetchLatestLedgerCloseTimeSec", () => {
  it("uses closeTime from getLatestLedger", async () => {
    const fetchMock = stubRpc({ getLatestLedger: { closeTime: 1_700_000_000 } });
    await expect(fetchLatestLedgerCloseTimeSec()).resolves.toBe(1_700_000_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to ledgerCloseTime when closeTime is missing", async () => {
    stubRpc({ getLatestLedger: { ledgerCloseTime: 1_700_000_005 } });
    await expect(fetchLatestLedgerCloseTimeSec()).resolves.toBe(1_700_000_005);
  });

  it("falls back to a getLedgers lookup keyed by the latest sequence", async () => {
    const fetchMock = stubRpc({
      getLatestLedger: { sequence: 42 },
      getLedgers: { ledgers: [{ ledgerCloseTime: "1700000010" }] },
    });
    await expect(fetchLatestLedgerCloseTimeSec()).resolves.toBe(1_700_000_010);
    const fallbackBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body)) as {
      method: string;
      params: { startLedger: number };
    };
    expect(fallbackBody.method).toBe("getLedgers");
    expect(fallbackBody.params.startLedger).toBe(42);
  });

  it("throws when no usable close time comes back", async () => {
    stubRpc({ getLatestLedger: { sequence: 7 }, getLedgers: { ledgers: [] } });
    await expect(fetchLatestLedgerCloseTimeSec()).rejects.toThrow("ledger close time unavailable");
  });

  it("rejects unsuccessful HTTP responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 503,
        json: async () => ({ result: { closeTime: 1_700_000_000 } }),
      }))
    );
    await expect(fetchLatestLedgerCloseTimeSec()).rejects.toThrow(
      "ledger RPC request failed with status 503"
    );
  });

  it("retries after a failed offset sync", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("network unavailable"))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ result: { closeTime: 1_700_000_010 } }),
      });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    await syncLedgerOffset();
    expect(getLedgerOffsetMs()).toBe(0);

    await syncLedgerOffset();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getLedgerOffsetMs()).not.toBe(0);
  });

  it("attaches a timeout signal to each RPC fetch", async () => {
    const fetchMock = stubRpc({ getLatestLedger: { closeTime: 1_700_000_000 } });
    await fetchLatestLedgerCloseTimeSec();
    expect(fetchMock.mock.calls[0][1]).toHaveProperty("signal");
  });
});
