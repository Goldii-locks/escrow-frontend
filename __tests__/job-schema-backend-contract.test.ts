/**
 * Contract test between `JobSchema` (app/lib/api_schemas.ts) and a real
 * `GET /api/jobs/:contractId` response (#1042).
 *
 * `escrow-backend` isn't checked out alongside this frontend repo, so there
 * is no `openapi.yaml` to generate a fixture from here. `job-detail.json`
 * is instead a best-effort reconstruction of the detail endpoint's actual
 * shape, built from how the rest of this codebase already describes and
 * consumes it (`app/lib/job_list_response.ts`'s own doc comment on which
 * fields the detail endpoint sends vs. the by-wallet list; the contract
 * fallback path in `app/lib/contract_job_state.ts` for `tokenSymbol` /
 * `tokenDecimals`; and the `?? <default>` fallbacks throughout
 * `app/(app)/dashboard/page.tsx`, `RefundPanel.tsx` and `MilestoneCard.tsx`
 * for the rest). It has not been diffed against a live backend response.
 *
 * `JobSchema` declares several fields this fixture does not provide. Every
 * one must be on `ALLOWED_MISSING_FIELDS` below with a reason, or this test
 * fails — so a newly added optional field forces an explicit decision
 * instead of silently validating by accident (every extra field here is
 * `.optional()`/`.nullish()`, so a missing field never fails Zod parsing on
 * its own).
 */
import { describe, expect, it } from "vitest";
import { JobSchema } from "@/app/lib/api_schemas";
import jobDetailFixture from "@/__tests__/fixtures/backend/job-detail.json";

/**
 * Job-level schema fields this fixture omits, and why. `gap` entries are
 * fields the issue identified as declared by the schema but not actually
 * sent by the backend detail endpoint today — real features (fund-milestone
 * button, lock banners, refund eligibility) silently no-op on them. `expected`
 * entries are fields that are correctly absent from this endpoint for a
 * documented reason, not drift.
 */
const ALLOWED_MISSING_FIELDS: Record<string, { kind: "expected" | "gap"; reason: string }> = {
  admin: {
    kind: "expected",
    reason: "optional third-party admin; absent whenever the escrow has no admin configured",
  },
  tokenSymbol: {
    kind: "expected",
    reason:
      "only set on the contract-fallback path (fetchJobStateFromContract in contract_job_state.ts), not by the indexer-backed detail endpoint",
  },
  tokenDecimals: {
    kind: "expected",
    reason: "same contract-fallback-only field as tokenSymbol",
  },
  pausedByAdmin: {
    kind: "gap",
    reason: "declared for #896 lock banners; backend detail endpoint doesn't send it yet",
  },
  pausedByEmergency: {
    kind: "gap",
    reason: "declared for #896 lock banners; backend detail endpoint doesn't send it yet",
  },
  cancelLocked: {
    kind: "gap",
    reason: "declared for #896 lock banners; backend detail endpoint doesn't send it yet",
  },
  fundingMode: {
    kind: "gap",
    reason: "drives the Fund-milestone button's per-milestone vs upfront mode; not sent yet",
  },
  fundedAt: {
    kind: "gap",
    reason: "drives RefundPanel's withdraw_unaccepted eligibility window; not sent yet",
  },
  acceptedCount: {
    kind: "gap",
    reason:
      "drives RefundPanel's refund eligibility (acceptedCount >= milestoneCount); not sent yet",
  },
  role: {
    kind: "expected",
    reason:
      "list-only: set by summaryToJob from the by-wallet summary row, never by the detail endpoint",
  },
  milestoneCount: {
    kind: "expected",
    reason: "list-only, same as role",
  },
  releasedCount: {
    kind: "expected",
    reason: "list-only, same as role",
  },
  latestEventType: {
    kind: "expected",
    reason: "list-only, same as role",
  },
  latestEventAt: {
    kind: "expected",
    reason: "list-only, same as role",
  },
  latestLedger: {
    kind: "expected",
    reason: "list-only, same as role",
  },
};

/** Per-milestone fields the fixture's milestones omit, and why. */
const ALLOWED_MISSING_MILESTONE_FIELDS: Record<
  string,
  { kind: "expected" | "gap"; reason: string }
> = {
  autoReleaseSeconds: {
    kind: "expected",
    reason: "job-level autoReleaseSeconds already covers the auto-release deadline on main",
  },
  dueAt: {
    kind: "gap",
    reason:
      "drives reclaim-overdue eligibility; backend detail endpoint doesn't send it per-milestone yet",
  },
  extensionSeconds: {
    kind: "gap",
    reason:
      "drives claim-deadline extensions; backend detail endpoint doesn't send it per-milestone yet",
  },
};

describe("JobSchema vs. a real GET /api/jobs/:contractId response (#1042)", () => {
  it("parses the reconstructed backend fixture", () => {
    expect(jobDetailFixture.success).toBe(true);
    const job = JobSchema.parse(jobDetailFixture.data);
    expect(job.id).toBe(jobDetailFixture.data.id);
    expect(job.milestones).toHaveLength(2);
  });

  it("accounts for every JobSchema field the fixture doesn't provide", () => {
    const providedKeys = new Set(Object.keys(jobDetailFixture.data));
    const schemaKeys = Object.keys(JobSchema.shape);

    const unaccounted = schemaKeys.filter(
      (key) => !providedKeys.has(key) && !(key in ALLOWED_MISSING_FIELDS)
    );

    expect(
      unaccounted,
      `JobSchema field(s) [${unaccounted.join(", ")}] are neither in the fixture nor on ` +
        `ALLOWED_MISSING_FIELDS — add an entry with a reason (expected omission, or a gap to close)`
    ).toEqual([]);
  });

  it("accounts for every MilestoneSchema field the fixture's milestones don't provide", () => {
    const milestoneSchemaKeys = Object.keys(
      JobSchema.shape.milestones.unwrap().unwrap().element.shape
    );
    for (const milestone of jobDetailFixture.data.milestones) {
      const providedKeys = new Set(Object.keys(milestone));
      const unaccounted = milestoneSchemaKeys.filter(
        (key) => !providedKeys.has(key) && !(key in ALLOWED_MISSING_MILESTONE_FIELDS)
      );
      expect(
        unaccounted,
        `Milestone field(s) [${unaccounted.join(", ")}] are neither in the fixture nor on ` +
          `ALLOWED_MISSING_MILESTONE_FIELDS`
      ).toEqual([]);
    }
  });

  it("fails when a schema field is neither in the fixture nor the allow-list", () => {
    const providedKeys = new Set(Object.keys(jobDetailFixture.data));
    const allowList = { ...ALLOWED_MISSING_FIELDS };
    // Simulate a brand-new optional field nobody has made a decision on yet.
    const schemaKeysWithNewField = [...Object.keys(JobSchema.shape), "brandNewOptionalField"];

    const unaccounted = schemaKeysWithNewField.filter(
      (key) => !providedKeys.has(key) && !(key in allowList)
    );

    expect(unaccounted).toContain("brandNewOptionalField");
  });
});
