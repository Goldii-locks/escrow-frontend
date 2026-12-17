/**
 * Maximum number of milestones the create form allows per escrow. Matches the
 * contract's `MAX_MILESTONES` (50, contracts/milestone-escrow/src/lib.rs in
 * Goldii-locks/escrow-contract). The contract enforces the cap in `initialize`
 * and `add_milestone` and tests that `get_job` and the cancel paths fit the
 * transaction budget at 50 milestones (milestone_cap_tests.rs), so a lower
 * frontend limit would only block jobs the contract accepts. Change both
 * together; __tests__/milestone-limits.test.ts pins the value.
 */
export const MAX_MILESTONES = 50;

export function milestoneLimitHint(max: number = MAX_MILESTONES): string {
  return `Up to ${max} milestones per escrow`;
}

export function isMilestoneCapReached(count: number, max: number = MAX_MILESTONES): boolean {
  return count >= max;
}
