import { describe, it, expect } from "vitest";
import { hashResolutionDecision } from "@/app/lib/dispute_reason";

describe("hashResolutionDecision (#1095)", () => {
  it("returns a 32-byte hex hash", async () => {
    expect(await hashResolutionDecision("CABC", 0, true)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("commits to the escrow, milestone and outcome", async () => {
    const base = await hashResolutionDecision("CABC", 0, true);
    expect(await hashResolutionDecision("CABC", 0, true)).toBe(base);
    expect(await hashResolutionDecision("CABC", 0, false)).not.toBe(base);
    expect(await hashResolutionDecision("CABC", 1, true)).not.toBe(base);
    expect(await hashResolutionDecision("CABD", 0, true)).not.toBe(base);
  });
});
