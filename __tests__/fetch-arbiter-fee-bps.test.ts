import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// #1076: unit tests for fetchArbiterFeeBps.
const simulateContractRead = vi.fn();
vi.mock("@/app/lib/contract_read", () => ({
  simulateContractRead: (...args: unknown[]) => simulateContractRead(...args),
}));

import { fetchArbiterFeeBps, MAX_ARBITER_FEE_BPS } from "@/app/lib/arbiter_fee";

const CONTRACT = "CAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQC526";

describe("fetchArbiterFeeBps (#1076)", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    simulateContractRead.mockReset();
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it("reads get_arbiter_fee_bps from the given contract", async () => {
    simulateContractRead.mockResolvedValue(250);
    await fetchArbiterFeeBps(CONTRACT);
    expect(simulateContractRead).toHaveBeenCalledWith(CONTRACT, "get_arbiter_fee_bps");
  });

  it("returns a number fee as is", async () => {
    simulateContractRead.mockResolvedValue(500);
    await expect(fetchArbiterFeeBps(CONTRACT)).resolves.toBe(500);
  });

  it("converts a bigint fee to a number", async () => {
    simulateContractRead.mockResolvedValue(BigInt(500));
    const result = await fetchArbiterFeeBps(CONTRACT);
    expect(result).toBe(500);
    expect(typeof result).toBe("number");
  });

  it("accepts the 0 and maximum bounds", async () => {
    simulateContractRead.mockResolvedValueOnce(0).mockResolvedValueOnce(MAX_ARBITER_FEE_BPS);
    await expect(fetchArbiterFeeBps(CONTRACT)).resolves.toBe(0);
    await expect(fetchArbiterFeeBps(CONTRACT)).resolves.toBe(MAX_ARBITER_FEE_BPS);
  });

  it.each([
    ["above the maximum", MAX_ARBITER_FEE_BPS + 1],
    ["negative", -1],
    ["non-integer", 12.5],
    ["NaN", NaN],
    ["a string", "500"],
    ["null", null],
    ["a bigint above the maximum", BigInt(MAX_ARBITER_FEE_BPS + 1)],
  ])("returns null when the fee is %s", async (_label, value) => {
    simulateContractRead.mockResolvedValue(value);
    await expect(fetchArbiterFeeBps(CONTRACT)).resolves.toBeNull();
  });

  it("returns null and logs once when the read throws", async () => {
    simulateContractRead.mockRejectedValue(new Error("rpc down"));
    await expect(fetchArbiterFeeBps(CONTRACT)).resolves.toBeNull();
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});
