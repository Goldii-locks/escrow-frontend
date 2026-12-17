import { describe, it, expect } from "vitest";
import {
  MAX_MILESTONES,
  isMilestoneCapReached,
  milestoneLimitHint,
} from "../app/lib/milestone_limits";

describe("milestone limits", () => {
  it("matches the contract's MAX_MILESTONES (50)", () => {
    expect(MAX_MILESTONES).toBe(50);
    expect(milestoneLimitHint()).toBe("Up to 50 milestones per escrow");
  });

  it("disables adding at the cap", () => {
    expect(isMilestoneCapReached(MAX_MILESTONES - 1)).toBe(false);
    expect(isMilestoneCapReached(MAX_MILESTONES)).toBe(true);
  });

  it("renders the hint with the cap", () => {
    expect(milestoneLimitHint(5)).toBe("Up to 5 milestones per escrow");
  });
});
