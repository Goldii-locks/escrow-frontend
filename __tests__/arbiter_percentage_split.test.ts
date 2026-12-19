import { describe, expect, it } from "vitest";
import { computePercentageSplitPreview } from "@/app/lib/arbiter_action_panel";

describe("computePercentageSplitPreview", () => {
  it("computes client and freelancer payouts for a valid percentage split", () => {
    const preview = computePercentageSplitPreview(250, 35);
    expect(preview).toEqual({
      clientPercent: 35,
      freelancerPercent: 65,
      clientAmount: 87.5,
      freelancerAmount: 162.5,
      valid: true,
    });
  });

  it("rejects out-of-range percentages and negative totals", () => {
    expect(computePercentageSplitPreview(100, -5).valid).toBe(false);
    expect(computePercentageSplitPreview(100, 105).valid).toBe(false);
    expect(computePercentageSplitPreview(-10, 50).valid).toBe(false);
  });
});
