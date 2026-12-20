// @vitest-environment jsdom
/**
 * URL prefill for the create form (#1121): every parameter, invalid and
 * oversized values, the 20-amount cap, and applying values through the
 * form handlers exactly once (nothing submits on load).
 */
import { renderHook } from "@testing-library/react";
import { StrKey } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAX_PREFILL_MILESTONES,
  parsePrefillParams,
  usePrefillFromUrl,
} from "@/app/(app)/create/usePrefillFromUrl";
import type { CreateJobForm } from "@/app/(app)/create/useCreateJobForm";

const FREELANCER = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 11));
const TOKEN = StrKey.encodeContract(Buffer.alloc(32, 12));

function fakeForm() {
  const handlers = {
    changeFreelancer: vi.fn(),
    changeToken: vi.fn(),
    changeDeadline: vi.fn(),
    addMilestone: vi.fn(),
    updateMilestone: vi.fn(),
    removeMilestone: vi.fn(),
  };
  const form = {
    details: handlers,
    scope: handlers,
  } as unknown as CreateJobForm;
  return { form, handlers };
}

afterEach(() => {
  window.history.pushState({}, "", "/create");
  vi.restoreAllMocks();
});

describe("parsePrefillParams", () => {
  it("reads every valid parameter", () => {
    const parsed = parsePrefillParams(
      `?freelancer=${FREELANCER}&token=${TOKEN}&amounts=500,250.5&days=14`
    );
    expect(parsed).toEqual({
      freelancer: FREELANCER,
      token: TOKEN,
      amounts: ["500", "250.5"],
      days: "14",
      notices: [],
    });
  });

  it("ignores an invalid freelancer with a notice naming it", () => {
    const parsed = parsePrefillParams("?freelancer=not-an-address");
    expect(parsed.freelancer).toBeUndefined();
    expect(parsed.notices.join(" ")).toContain("freelancer");
    expect(parsed.notices.join(" ")).toContain("not-an-address");
  });

  it("accepts a contract address as freelancer but rejects it as an invalid token shape", () => {
    const contract = StrKey.encodeContract(Buffer.alloc(32, 13));
    expect(parsePrefillParams(`?freelancer=${contract}`).freelancer).toBe(contract);
    const parsed = parsePrefillParams(`?token=${FREELANCER}`);
    expect(parsed.token).toBeUndefined();
    expect(parsed.notices.join(" ")).toContain("token");
  });

  it("ignores invalid days values (zero, fractional, over the cap)", () => {
    for (const days of ["0", "7.5", "366", "soon"]) {
      const parsed = parsePrefillParams(`?days=${days}`);
      expect(parsed.days, days).toBeUndefined();
      expect(parsed.notices.join(" ")).toContain(days);
    }
    expect(parsePrefillParams("?days=365").days).toBe("365");
    expect(parsePrefillParams("?days=1").days).toBe("1");
  });

  it("keeps valid amounts and drops invalid entries with notices", () => {
    const parsed = parsePrefillParams("?amounts=100,abc,0,1.12345678,,250.5");
    expect(parsed.amounts).toEqual(["100", "250.5"]);
    expect(parsed.notices.join(" ")).toContain("abc");
    expect(parsed.notices.join(" ")).toContain("0");
    expect(parsed.notices.join(" ")).toContain("1.12345678");
  });

  it("cuts amounts over 20 entries with a notice", () => {
    const many = Array.from({ length: MAX_PREFILL_MILESTONES + 1 }, (_, i) => `${i + 1}`).join(",");
    const parsed = parsePrefillParams(`?amounts=${many}`);
    expect(parsed.amounts).toHaveLength(MAX_PREFILL_MILESTONES);
    expect(parsed.amounts[MAX_PREFILL_MILESTONES - 1]).toBe(`${MAX_PREFILL_MILESTONES}`);
    expect(parsed.notices.join(" ")).toContain("first 20");
  });

  it("ignores oversized values instead of parsing them", () => {
    const hugeAmount = "9".repeat(64);
    const parsed = parsePrefillParams(`?amounts=100,${hugeAmount}`);
    expect(parsed.amounts).toEqual(["100"]);
    expect(parsed.notices.join(" ")).toContain(hugeAmount);

    const parsedDays = parsePrefillParams(`?days=${"9".repeat(2000)}`);
    expect(parsedDays.days).toBeUndefined();
    expect(parsedDays.notices.length).toBeGreaterThan(0);
  });

  it("never takes the client's own address from the URL", () => {
    const parsed = parsePrefillParams(`?client=${FREELANCER}&freelancer=${TOKEN}`);
    expect(parsed.freelancer).toBe(TOKEN);
    expect(parsed).not.toHaveProperty("client");
  });

  it("returns nothing for an empty query string", () => {
    expect(parsePrefillParams("")).toEqual({ amounts: [], notices: [] });
    expect(parsePrefillParams("?")).toEqual({ amounts: [], notices: [] });
  });
});

describe("usePrefillFromUrl", () => {
  it("applies valid parameters through the form handlers", () => {
    window.history.pushState(
      {},
      "",
      `/create?freelancer=${FREELANCER}&token=${TOKEN}&amounts=500,500&days=7`
    );
    const { form, handlers } = fakeForm();

    const { result } = renderHook(() => usePrefillFromUrl(form));

    expect(handlers.changeFreelancer).toHaveBeenCalledWith(FREELANCER);
    expect(handlers.changeToken).toHaveBeenCalledWith(TOKEN);
    expect(handlers.changeDeadline).toHaveBeenCalledWith("7");
    expect(handlers.updateMilestone).toHaveBeenCalledWith(0, "500");
    expect(handlers.addMilestone).toHaveBeenCalledTimes(1);
    expect(handlers.updateMilestone).toHaveBeenCalledWith(1, "500");
    expect(result.current).toEqual([]);
  });

  it("reports invalid parameters as notices and applies none of them", () => {
    window.history.pushState({}, "", "/create?freelancer=bogus&days=9999");
    const { form, handlers } = fakeForm();

    const { result } = renderHook(() => usePrefillFromUrl(form));

    expect(handlers.changeFreelancer).not.toHaveBeenCalled();
    expect(handlers.changeDeadline).not.toHaveBeenCalled();
    expect(result.current.join(" ")).toContain("bogus");
    expect(result.current.join(" ")).toContain("9999");
  });

  it("applies amounts only once even across rerenders", () => {
    window.history.pushState({}, "", "/create?amounts=500,500");
    const { form, handlers } = fakeForm();

    const { rerender } = renderHook(() => usePrefillFromUrl(form));
    rerender();

    expect(handlers.addMilestone).toHaveBeenCalledTimes(1);
    expect(handlers.updateMilestone).toHaveBeenCalledTimes(2);
  });
});
