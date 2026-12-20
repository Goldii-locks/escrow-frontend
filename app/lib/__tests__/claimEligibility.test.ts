import { describe, expect, it } from "vitest";
import { computeAutoReleaseDeadlineMs } from "../claimEligibility";

const BASE = 1_700_000_000; // epoch seconds
const BASE_MS = BASE * 1000; // epoch milliseconds

describe("computeAutoReleaseDeadlineMs", () => {
  describe("rejection branches", () => {
    it("returns null for null deliveredAt", () => {
      expect(computeAutoReleaseDeadlineMs(null, 86400)).toBeNull();
    });

    it("returns null for undefined deliveredAt", () => {
      expect(computeAutoReleaseDeadlineMs(undefined, 86400)).toBeNull();
    });

    it("returns null for zero deliveredAt", () => {
      expect(computeAutoReleaseDeadlineMs(0, 86400)).toBeNull();
    });

    it("returns null for negative deliveredAt", () => {
      expect(computeAutoReleaseDeadlineMs(-1, 86400)).toBeNull();
    });

    it("returns null for negative autoReleaseSeconds", () => {
      expect(computeAutoReleaseDeadlineMs(BASE, -1)).toBeNull();
    });

    it("returns null for non-finite autoReleaseSeconds", () => {
      expect(computeAutoReleaseDeadlineMs(BASE, Infinity)).toBeNull();
      expect(computeAutoReleaseDeadlineMs(BASE, NaN)).toBeNull();
    });

    it("returns null for an unparseable string deliveredAt", () => {
      expect(computeAutoReleaseDeadlineMs("not-a-date", 86400)).toBeNull();
    });
  });

  describe("seconds vs milliseconds equivalence", () => {
    it("gives the same deadline for seconds and milliseconds input", () => {
      const autoReleaseSeconds = 86400;
      const fromSeconds = computeAutoReleaseDeadlineMs(BASE, autoReleaseSeconds);
      const fromMs = computeAutoReleaseDeadlineMs(BASE_MS, autoReleaseSeconds);

      expect(fromSeconds).toBe(fromMs);
      expect(fromSeconds).toBe((BASE + autoReleaseSeconds) * 1000);
    });

    it("treats a sub-1e12 number as seconds", () => {
      const result = computeAutoReleaseDeadlineMs(BASE, 3600);
      expect(result).toBe((BASE + 3600) * 1000);
    });

    it("treats a 1e12+ number as milliseconds", () => {
      const result = computeAutoReleaseDeadlineMs(BASE_MS, 3600);
      expect(result).toBe(BASE_MS + 3600 * 1000);
    });
  });

  describe("extension handling", () => {
    it("adds a finite extension to the deadline", () => {
      const base = computeAutoReleaseDeadlineMs(BASE, 86400)!;
      const extended = computeAutoReleaseDeadlineMs(BASE, 86400, 3600)!;
      expect(extended).toBe(base + 3600 * 1000);
    });

    it("ignores a non-finite extension", () => {
      const base = computeAutoReleaseDeadlineMs(BASE, 86400)!;
      expect(computeAutoReleaseDeadlineMs(BASE, 86400, Infinity)).toBe(base);
      expect(computeAutoReleaseDeadlineMs(BASE, 86400, NaN)).toBe(base);
    });

    it("ignores a null extension", () => {
      const base = computeAutoReleaseDeadlineMs(BASE, 86400)!;
      expect(computeAutoReleaseDeadlineMs(BASE, 86400, null)).toBe(base);
    });

    it("works with no extension argument", () => {
      const result = computeAutoReleaseDeadlineMs(BASE, 86400);
      expect(result).toBe((BASE + 86400) * 1000);
    });

    it("accepts an ISO string deliveredAt", () => {
      const result = computeAutoReleaseDeadlineMs("2026-01-01T00:00:00Z", 86400);
      expect(result).toBe(Date.parse("2026-01-01T00:00:00Z") + 86400 * 1000);
    });
  });
});
