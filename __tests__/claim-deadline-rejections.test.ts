import { describe, expect, it } from "vitest";
import { computeAutoReleaseDeadlineMs } from "@/app/lib/claimEligibility";

// #1079: the rejection branches of computeAutoReleaseDeadlineMs.
const BASE = 1_700_000_000; // epoch seconds
const BASE_MS = BASE * 1000; // epoch milliseconds

const deadline = (
  deliveredAt: unknown,
  autoReleaseSeconds: unknown,
  extensionSeconds?: unknown
): number | null =>
  computeAutoReleaseDeadlineMs({ deliveredAt, autoReleaseSeconds, extensionSeconds } as Parameters<
    typeof computeAutoReleaseDeadlineMs
  >[0]);

describe("computeAutoReleaseDeadlineMs rejection branches (#1079)", () => {
  it.each([
    ["null", null],
    ["undefined", undefined],
    ["zero", 0],
    ["negative", -1],
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["a string", "not-a-date"],
  ])("returns null when deliveredAt is %s", (_label, deliveredAt) => {
    expect(deadline(deliveredAt, 86400)).toBeNull();
  });

  it.each([
    ["negative", -1],
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["missing", undefined],
    ["a string", "86400"],
  ])("returns null when autoReleaseSeconds is %s", (_label, autoReleaseSeconds) => {
    expect(deadline(BASE, autoReleaseSeconds)).toBeNull();
  });

  it("accepts a zero autoReleaseSeconds", () => {
    expect(deadline(BASE, 0)).toBe(BASE_MS);
  });
});

describe("computeAutoReleaseDeadlineMs accepted inputs (#1079)", () => {
  it("treats deliveredAt below 1e12 as seconds and above as milliseconds", () => {
    expect(deadline(BASE, 3600)).toBe(BASE_MS + 3600 * 1000);
    expect(deadline(BASE_MS, 3600)).toBe(BASE_MS + 3600 * 1000);
  });

  it("adds a finite extension", () => {
    expect(deadline(BASE, 86400, 3600)).toBe(BASE_MS + (86400 + 3600) * 1000);
  });

  it.each([
    ["Infinity", Infinity],
    ["NaN", NaN],
    ["null", null],
    ["undefined", undefined],
  ])("ignores a %s extension", (_label, extension) => {
    expect(deadline(BASE, 86400, extension)).toBe(BASE_MS + 86400 * 1000);
  });
});
