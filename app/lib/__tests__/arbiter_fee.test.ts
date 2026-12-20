import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { fetchArbiterFeeBps, MAX_ARBITER_FEE_BPS } from "../arbiter_fee";

const fetchMock = vi.fn();
const errorMock = vi.spyOn(console, "error");
const warnMock = vi.spyOn(console, "warn");

beforeEach(() => {
  fetchMock.mockReset();
  errorMock.mockClear();
  warnMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchArbiterFeeBps", () => {
  it("returns a bigint fee as a number", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ get_arbiter_fee_bps: BigInt(500) }),
    });

    const result = await fetchArbiterFeeBps();

    expect(result).toBe(500);
    expect(typeof result).toBe("number");
  });

  it("returns a number fee as-is", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ get_arbiter_fee_bps: 500 }),
    });

    const result = await fetchArbiterFeeBps();

    expect(result).toBe(500);
    expect(typeof result).toBe("number");
  });

  it("returns null for a fee above MAX_ARBITER_FEE_BPS", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ get_arbiter_fee_bps: MAX_ARBITER_FEE_BPS + 1 }),
    });

    const result = await fetchArbiterFeeBps();

    expect(result).toBeNull();
    expect(warnMock).toHaveBeenCalledWith(
      expect.stringContaining("fee out of range"),
    );
  });

  it("returns null for a non-integer fee", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ get_arbiter_fee_bps: 500.5 }),
    });

    const result = await fetchArbiterFeeBps();

    expect(result).toBeNull();
    expect(warnMock).toHaveBeenCalledWith(
      expect.stringContaining("fee out of range"),
    );
  });

  it("returns null for a non-numeric fee value", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ get_arbiter_fee_bps: "not-a-number" }),
    });

    const result = await fetchArbiterFeeBps();

    expect(result).toBeNull();
    expect(warnMock).toHaveBeenCalledWith(
      expect.stringContaining("invalid fee value"),
    );
  });

  it("returns null and logs once on a thrown read error", async () => {
    const readError = new Error("network down");
    fetchMock.mockRejectedValue(readError);

    const result = await fetchArbiterFeeBps();

    expect(result).toBeNull();
    expect(errorMock).toHaveBeenCalledTimes(1);
    expect(errorMock).toHaveBeenCalledWith(
      expect.stringContaining("read error"),
      readError,
    );
  });

  it("returns null for a non-ok HTTP response", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
    });

    const result = await fetchArbiterFeeBps();

    expect(result).toBeNull();
    expect(warnMock).toHaveBeenCalledWith(
      expect.stringContaining("read failed"),
    );
  });
});
