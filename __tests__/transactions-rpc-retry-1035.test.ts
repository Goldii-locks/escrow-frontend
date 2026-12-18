/**
 * Tests for issue #1035: transient RPC errors during confirmation polling
 * must not abort the wait — they should be treated as "not yet known" and
 * the loop must keep retrying until the deadline.
 *
 * Uses vitest's fake timers to control wall-clock without real delays.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ── Module-level mock for the RPC server ──────────────────────────────────
// The mock factory is hoisted; we control behaviour per-test via mockGetTx.

const mockGetTransaction = vi.fn();

vi.mock("@/app/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/config")>()),
  createRpcServer: async () => ({
    getTransaction: mockGetTransaction,
    getLatestLedger: async () => ({ sequence: 1000 }),
  }),
}));

// Skip XDR verification — not relevant to confirmation polling.
vi.mock("@/app/lib/tx_verification", () => ({ verifyPreparedTransaction: vi.fn() }));

// ── Fixtures ──────────────────────────────────────────────────────────────

const TX_HASH = "deadbeef1234deadbeef1234deadbeef1234deadbeef1234deadbeef1234dead";

const BUILD_TX_BODY = { success: true, xdr: "PLACEHOLDER_XDR" };
const SUBMIT_BODY = {
  success: true,
  data: { hash: TX_HASH, status: "PENDING" },
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function mockBuildAndSubmit() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/jobs/build-tx")) return jsonResponse(BUILD_TX_BODY);
      if (url.endsWith("/api/jobs/submit")) return jsonResponse(SUBMIT_BODY);
      return jsonResponse({ success: false }, 404);
    })
  );
}

const BASE_TX = {
  method: "fund_escrow",
  args: [] as { type: string; value: unknown }[],
  sourceAddress: "G" + "A".repeat(55),
  signTransaction: async () => "SIGNED_XDR",
};

// ── Tests ─────────────────────────────────────────────────────────────────

describe("waitForTransactionConfirmation — transient RPC error resilience (#1035)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mockBuildAndSubmit();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("resolves normally when first two getTransaction calls reject and the third returns SUCCESS", async () => {
    // Load the SDK before the fake-timer run; importing it inside the mock
    // can take several seconds on a cold cache and exceed the test timeout.
    const { Api } = await import("@stellar/stellar-sdk/rpc");
    let callCount = 0;
    mockGetTransaction.mockImplementation(async () => {
      callCount += 1;
      if (callCount < 3) {
        throw new Error("RPC 503 Service Unavailable");
      }
      return { status: Api.GetTransactionStatus.SUCCESS };
    });

    const { submitContractTransaction } = await import("@/app/lib/transactions");

    const promise = submitContractTransaction(BASE_TX);

    // Advance past two poll intervals (1 500 ms each) plus per-call timeouts.
    await vi.advanceTimersByTimeAsync(10_000);

    const txHash = await promise;
    expect(txHash).toBe(TX_HASH);
    expect(callCount).toBe(3);
  });

  it('ends with "could not confirm in time" when every getTransaction call rejects', async () => {
    mockGetTransaction.mockRejectedValue(new Error("Network error"));

    const { submitContractTransaction } = await import("@/app/lib/transactions");

    const promise = submitContractTransaction(BASE_TX);
    // Attach the rejection handler before the timers run so the rejection is
    // never reported as unhandled while the fake clock advances.
    const assertion = expect(promise).rejects.toThrow(/could not confirm.*in time/i);

    // Advance well past the 30-second confirmation timeout.
    await vi.advanceTimersByTimeAsync(60_000);

    await assertion;
  });
});
