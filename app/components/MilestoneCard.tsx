"use client";

import { useState } from "react";
import { ActionState } from "@/app/hooks/useActionStates";
import CountdownTimer from "@/app/components/CountdownTimer";
import TxStatusBanner from "@/app/components/TxStatusBanner";
import ButtonSpinner from "@/app/components/ButtonSpinner";
import DisputeRaiseModal from "@/app/components/DisputeRaiseModal";
import ArbiterActionPanel from "@/app/components/ArbiterActionPanel";
import { formatBaseUnits, parseDecimalToBaseUnits } from "@/app/lib/amounts";
import { getClaimEligibility, CLAIM_UNKNOWN_DEADLINE_NOTE } from "@/app/lib/claimEligibility";
import { canApprove, canMarkDelivered, canResolveDispute } from "@/app/lib/milestone_actions";
import ReleaseConfirmModal from "@/app/components/ReleaseConfirmModal";
import DisputeEvidenceList from "@/app/components/DisputeEvidenceList";
import { useLedgerNow } from "@/app/hooks/useLedgerNow";
import { formatFeeBps, getArbiterResolutionBreakdown } from "@/app/lib/arbiter_fee";

interface Milestone {
  index: number;
  amount: string;
  status: string;
  releasedAmount?: string;
  /** On-chain `delivered_at` (epoch seconds or ms). */
  deliveredAt?: number | null;
  /** On-chain `auto_release_seconds`. */
  autoReleaseSeconds?: number | null;
  /** Total deadline extension in seconds. */
  extensionSeconds?: number | null;
  /** Whether this milestone is funded (per-milestone funding only). */
  funded?: boolean | null;
  /** SHA-256 of the freelancer's deliverable, when one was attached (#823). */
  deliverableHash?: string | null;
  /** Whether the displayed deliverable hash matches the content on file. */
  deliverableHashMatch?: boolean | null;
}

/**
 * Field-level and general error messages surfaced inside the card.
 *
 * - `amount`     – shown beneath the amount value (e.g. "Amount must be greater than 0")
 * - `status`     – shown beneath the status badge (e.g. "Unknown status value")
 * - `general`    – shown as a top-level alert banner above the card body
 * - `partialAmt` – validation error on the partial-release amount input
 */
export interface MilestoneCardErrors {
  amount?: string;
  status?: string;
  general?: string;
  partialAmt?: string;
}

interface Props {
  milestone?: Milestone | null;
  isClient: boolean;
  isFreelancer: boolean;
  isArbiter?: boolean;
  resolveDisputeState?: ActionState;
  isResolveDisputePending?: boolean;
  onResolveDispute?: (index: number, releaseToFreelancer: boolean) => void;
  partialReleaseState: ActionState;
  claimAutoReleaseState: ActionState;
  isPartialReleasePending: boolean;
  isClaimAutoReleasePending: boolean;
  amountDecimals?: number;
  amountSymbol?: string;
  /** Optional field-level / general error messages to render inside the card. */
  errors?: MilestoneCardErrors;
  /**
   * When true the escrow is paused or cancel-locked (#896); all action
   * buttons are disabled. `lockTooltip` is shown as the button title.
   */
  escrowLocked?: boolean;
  /** Tooltip text shown on disabled buttons when escrowLocked is true. */
  lockTooltip?: string;
  /**
   * Absolute auto-release deadline (epoch ms) for a Delivered milestone. When
   * provided, a CountdownTimer is shown next to the status badge.
   */
  autoReleaseDeadline?: number | null;
  /**
   * Total auto-release window length in ms. Used with
   * {@link deadlineWarningThresholdMs} defaults (10% of window, 24h floor).
   */
  autoReleaseWindowMs?: number | null;
  /**
   * Override for when the deadline-approaching warning badge appears.
   * Defaults to max(24h, 10% of autoReleaseWindowMs) when window is known,
   * otherwise a flat 24h floor.
   */
  deadlineWarningThresholdMs?: number;
  onPartialRelease?: (index: number, amount: string) => void;
  onClaimAutoRelease?: (index: number) => void;
  onMarkDelivered?: (i: number) => void;
  onApprove?: (i: number) => void;
  onDispute?: (i: number) => void;
  /** Full address of the freelancer (recipient of approve/partial releases), shown shortened in the confirmation modal. */
  freelancerAddress?: string | null;
  /**
   * Escrow's arbiter fee in basis points (`get_arbiter_fee_bps`, #900). Used
   * to show the remaining amount, fee and payout on a disputed milestone.
   * `null` means unknown; `undefined` hides the breakdown.
   */
  arbiterFeeBps?: number | null;
  /** Whether the arbiter fee rate is still being read. */
  isArbiterFeeLoading?: boolean;
  /**
   * Batch approval (#899): when true, a Delivered milestone shows a checkbox
   * so the client can approve several in one transaction.
   */
  selectable?: boolean;
  /** Whether this milestone is selected for batch approval. */
  selected?: boolean;
  /** Called when the batch-approval checkbox changes. */
  onSelectChange?: (index: number, selected: boolean) => void;
  /**
   * True while the freelancer or arbiter has not accepted the job (#802).
   * `mark_delivered` and `raise_dispute` revert with `NotAccepted` until both
   * have, so the buttons stay disabled and `acceptanceMessage` explains who
   * is still missing.
   */
  acceptancePending?: boolean;
  /** Explanation shown while `acceptancePending` blocks delivery/dispute. */
  acceptanceMessage?: string | null;
  /**
   * The job's funding mode ("Upfront" | "PerMilestone"). When "PerMilestone"
   * and the milestone is Pending and unfunded, a per-milestone "Fund" button
   * is shown instead of the job-level button (#822).
   */
  fundingMode?: string | null;
  /** Fund this milestone (per-milestone funding only). */
  onFundMilestone?: (index: number) => void;
  /** Whether a per-milestone fund is in flight for this milestone. */
  isFundMilestonePending?: boolean;
  /**
   * SHA-256 of the freelancer's deliverable for this milestone (#823). When
   * present, shown beneath the status with a match indicator.
   */
  deliverableHash?: string | null;
  /** Whether the stored deliverable content matches `deliverableHash`. */
  deliverableHashMatch?: boolean | null;
  /**
   * Evidence submission state for a Disputed milestone (#820).
   * `remainingSlots` counts how many of the on-chain evidence entries are
   * still free; `submitted` counts what this party has already attached.
   */
  evidenceState?: { remainingSlots: number; submitted: number } | null;
  /** Open the evidence-attach flow for this disputed milestone. */
  onAddEvidence?: (index: number) => void;
  /**
   * Contract id of the job this milestone belongs to (#1107). When present on
   * a Disputed milestone, the submitted-evidence list is shown beneath the
   * card summary; it is fetched lazily when expanded.
   */
  contractId?: string | null;
  /** Connected wallet address, used to mark the viewer's own evidence ("you"). */
  currentAddress?: string | null;
}

const statusColor: Record<string, string> = {
  Pending: "bg-warning-soft/10 text-warning-soft border-warning-soft/20",
  Delivered: "bg-info-soft/10 text-info-soft border-info-soft/20",
  Released: "bg-success-soft/10 text-success-soft border-success-soft/20",
  PartiallyReleased: "bg-partial/10 text-partial border-partial/30",
  Disputed: "bg-danger-soft/10 text-danger-soft border-danger-soft/20",
  Refunded: "bg-text-muted/10 text-text-muted border-text-muted/20",
};

const baseBtn =
  "text-xs px-3 py-1.5 rounded-lg transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page disabled:opacity-40 disabled:cursor-not-allowed";

/** Default warning floor: badge shows within the last 24 hours regardless of window size. */
export const DEADLINE_WARNING_FLOOR_MS = 24 * 60 * 60 * 1000;

/** Default fraction of the auto-release window used for the warning threshold. */
export const DEADLINE_WARNING_RATIO = 0.1;

/**
 * Resolve the deadline-warning threshold: explicit override wins; otherwise
 * max(24h floor, last 10% of the total window), falling back to the 24h floor.
 */
export function resolveDeadlineWarningThresholdMs(
  windowMs?: number | null,
  overrideMs?: number
): number {
  if (typeof overrideMs === "number" && overrideMs >= 0) {
    return overrideMs;
  }
  if (typeof windowMs === "number" && windowMs > 0) {
    return Math.max(DEADLINE_WARNING_FLOOR_MS, Math.floor(windowMs * DEADLINE_WARNING_RATIO));
  }
  return DEADLINE_WARNING_FLOOR_MS;
}

/**
 * Compute the release percentage (0–100) for PartiallyReleased milestones.
 * Returns null if either value is missing, zero, or non-numeric.
 */
function getReleasePercent(releasedAmount: string | undefined, totalAmount: string): number | null {
  const released = Number(releasedAmount);
  const total = Number(totalAmount);
  if (!releasedAmount || isNaN(released) || isNaN(total) || total <= 0) {
    return null;
  }
  return Math.min(100, Math.max(0, Math.round((released / total) * 100)));
}

/**
 * Compute the unreleased balance (in base units) for a milestone.
 * Returns null if the total or released amount isn't a valid integer string.
 */
function unreleasedBalance(milestone: Milestone): bigint | null {
  try {
    const total = BigInt(milestone.amount);
    const released = BigInt(milestone.releasedAmount ?? "0");
    return total - released;
  } catch {
    return null;
  }
}

export default function MilestoneCard({
  milestone,
  isClient,
  isFreelancer,
  isArbiter,
  resolveDisputeState,
  isResolveDisputePending,
  onResolveDispute,
  errors,
  autoReleaseDeadline,
  autoReleaseWindowMs,
  deadlineWarningThresholdMs,
  amountDecimals = 7,
  amountSymbol = "XLM",
  onMarkDelivered,
  onApprove,
  onDispute,
  onClaimAutoRelease,
  isClaimAutoReleasePending,
  partialReleaseState,
  isPartialReleasePending,
  onPartialRelease,
  freelancerAddress,
  escrowLocked = false,
  lockTooltip = "",
  arbiterFeeBps,
  isArbiterFeeLoading = false,
  selectable = false,
  selected = false,
  onSelectChange,
  acceptancePending = false,
  acceptanceMessage = null,
  fundingMode = null,
  onFundMilestone,
  isFundMilestonePending = false,
  deliverableHash = null,
  deliverableHashMatch = null,
  evidenceState = null,
  onAddEvidence,
  contractId = null,
  currentAddress = null,
  ...unusedProps
}: Props) {
  void unusedProps;

  // Local state for the partial-release amount input and its validation error
  // Raising a dispute now goes through a confirmation modal rather than
  // firing onDispute straight from the button, so the reason can be captured
  // and the irreversibility spelled out before anything is submitted.
  const [isDisputeModalOpen, setIsDisputeModalOpen] = useState(false);
  const [partialAmount, setPartialAmount] = useState("");
  const [partialAmtError, setPartialAmtError] = useState<string | null>(null);

  // Confirmation modal for irreversible payout actions (approve / partial
  // release). The action and its validated args are staged here so the user
  // can review the amount in token units, the recipient and the remaining
  // balance before anything is submitted to the contract.
  const [isReleaseConfirmOpen, setIsReleaseConfirmOpen] = useState(false);
  const [pendingRelease, setPendingRelease] = useState<{
    kind: "approve" | "partial";
    index: number;
    amount?: string;
  } | null>(null);

  // Whether the auto-release deadline has passed. `mountedAt` is captured
  // once via a lazy initializer (mirrors CountdownTimer's own pattern) so
  // the render body never calls Date.now() directly; `liveElapsed` catches
  // the case where the deadline passes while this card stays mounted, via
  // CountdownTimer's onElapsed callback below.
  const [mountedAt] = useState<number>(() => Date.now());
  const [liveElapsed, setLiveElapsed] = useState(false);
  const isDeadlineElapsed =
    liveElapsed || (typeof autoReleaseDeadline === "number" && autoReleaseDeadline <= mountedAt);

  // Claim eligibility comes from on-chain job data; the backend deadline only
  // refines it, and an unknown deadline still shows the button.
  const ledgerNow = useLedgerNow();
  const claimEligibility = getClaimEligibility({
    deliveredAt: milestone?.deliveredAt,
    autoReleaseSeconds: milestone?.autoReleaseSeconds,
    extensionSeconds: milestone?.extensionSeconds,
    backendDeadlineMs: autoReleaseDeadline,
    now: ledgerNow,
  });

  const warningThresholdMs = resolveDeadlineWarningThresholdMs(
    autoReleaseWindowMs,
    deadlineWarningThresholdMs
  );

  // Whether the auto-release deadline is within the warning window. Same
  // mount-time-snapshot + live-callback pattern as isDeadlineElapsed above.
  const [liveWarning, setLiveWarning] = useState(false);
  const isWithinDeadlineWarning =
    !isDeadlineElapsed &&
    (liveWarning ||
      (typeof autoReleaseDeadline === "number" &&
        autoReleaseDeadline - mountedAt > 0 &&
        autoReleaseDeadline - mountedAt <= warningThresholdMs));

  /**
   * Smallest positive amount expressible for the token's decimals, used as
   * the input's step (e.g. 0.0000001 for a 7-decimal token).
   * Issue #824: the partial-release input accepts decimal token amounts.
   */
  const amountStep = amountDecimals > 0 ? `0.${"0".repeat(amountDecimals - 1)}1` : "1";

  /** Client-side validation + submission handler for partial release. */
  function handlePartialReleaseSubmit() {
    if (!milestone) return;
    setPartialAmtError(null);

    const trimmed = partialAmount.trim();
    if (!trimmed) {
      setPartialAmtError("Enter an amount to release.");
      return;
    }

    // Issue #824: accept decimal token amounts and convert them to base
    // units so onPartialRelease receives the i128 value the contract needs.
    let parsed: bigint;
    try {
      parsed = parseDecimalToBaseUnits(trimmed, amountDecimals);
    } catch (err) {
      setPartialAmtError(
        err instanceof Error ? err.message : `Enter a valid amount in ${amountSymbol}.`
      );
      return;
    }

    if (parsed <= BigInt(0)) {
      setPartialAmtError("Amount must be greater than 0.");
      return;
    }

    const remaining = unreleasedBalance(milestone);
    if (remaining !== null && parsed > remaining) {
      // Issue #824: show the remaining balance in token units, not stroops.
      setPartialAmtError(
        `Amount exceeds the remaining balance of ${formatBaseUnits(remaining.toString(), {
          decimals: amountDecimals,
        })} ${amountSymbol}.`
      );
      return;
    }

    // Stage the partial release for confirmation instead of submitting
    // straight to the contract. The staged amount is the base-unit integer
    // string; the confirmation modal formats it in token units.
    setPendingRelease({ kind: "partial", index: milestone.index, amount: parsed.toString() });
    setIsReleaseConfirmOpen(true);
  }

  /** Confirm a staged approve or partial release and invoke its handler. */
  function handleConfirmRelease() {
    if (!pendingRelease) return;
    if (pendingRelease.kind === "approve") {
      onApprove?.(pendingRelease.index);
    } else if (pendingRelease.kind === "partial" && pendingRelease.amount != null) {
      onPartialRelease?.(pendingRelease.index, pendingRelease.amount);
    }
    setPendingRelease(null);
    setIsReleaseConfirmOpen(false);
  }

  if (
    !milestone ||
    milestone.index === undefined ||
    milestone.amount === undefined ||
    milestone.status === undefined ||
    typeof milestone.index !== "number" ||
    typeof milestone.amount !== "string" ||
    typeof milestone.status !== "string"
  ) {
    return (
      <div
        data-testid="milestone-empty-state"
        role="region"
        aria-label="No milestones"
        className="max-h-[85vh] overflow-y-auto sm:max-h-none sm:overflow-visible border border-border-strong rounded-lg p-4 bg-surface-card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
      >
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-semibold text-text-secondary">No milestones available</p>
          <p className="text-xs text-text-muted">
            This job has no milestone data yet. Add milestones in the create job form to track
            delivery and releases.
          </p>
        </div>
        <span
          aria-label="Status: waiting for milestones"
          className="text-xs px-2 py-1 rounded-full border border-border-subtle bg-surface-field text-text-muted whitespace-nowrap"
        >
          Waiting for milestones
        </span>
      </div>
    );
  }

  // Human-readable milestone number (1-based) used in aria labels
  const milestoneNumber = milestone.index + 1;
  const milestoneLabel = `Milestone ${milestoneNumber}`;

  // Unique id for the error live region so buttons can reference it
  const errorRegionId = `milestone-${milestone.index}-errors`;

  const isPartiallyReleased = milestone.status === "PartiallyReleased";
  const displayAmount = formatBaseUnits(milestone.amount, { decimals: amountDecimals });
  const releasePercent = isPartiallyReleased
    ? getReleasePercent(milestone.releasedAmount, milestone.amount)
    : null;
  const isDisputed = milestone.status === "Disputed";
  const feeBreakdown =
    isDisputed && arbiterFeeBps !== undefined
      ? getArbiterResolutionBreakdown({
          amount: milestone.amount,
          releasedAmount: milestone.releasedAmount,
          feeBps: arbiterFeeBps,
        })
      : null;
  const showBatchCheckbox = selectable && isClient && milestone.status === "Delivered";
  const showDeliver = canMarkDelivered(milestone, isFreelancer);
  const showDispute =
    (isClient || isFreelancer) &&
    ["Pending", "Delivered", "PartiallyReleased"].includes(milestone.status);
  // Acceptance blocks a scripted action more specifically than an escrow lock,
  // so its explanation wins when both apply.
  const blockedTitle = acceptancePending
    ? (acceptanceMessage ?? undefined)
    : escrowLocked
      ? lockTooltip
      : undefined;

  return (
    <div
      data-testid="milestone-card"
      role="region"
      aria-label={milestoneLabel}
      aria-describedby={errors?.general ? errorRegionId : undefined}
      className="
        max-h-[85vh] overflow-y-auto sm:max-h-none sm:overflow-visible
        border border-border-strong rounded-lg p-4 bg-surface-card
        flex flex-col gap-3
        sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4
        transition-all duration-200
        hover:border-accent-soft/40 hover:bg-surface-card/80
        focus-within:outline-none focus-within:ring-2 focus-within:ring-accent-soft focus-within:ring-offset-2 focus-within:ring-offset-surface-page
      "
    >
      {/* General error alert banner — aria-live so it announces dynamically */}
      {errors?.general && (
        <div
          id={errorRegionId}
          role="alert"
          aria-live="assertive"
          aria-atomic="true"
          data-testid="milestone-card-error-alert"
          className="w-full rounded-lg bg-danger/10 border border-danger/30 px-3 py-2 text-sm text-danger-soft sm:col-span-full"
        >
          {errors.general}
        </div>
      )}

      {/* Milestone info */}
      <div className="min-w-0 flex-1">
        {showBatchCheckbox ? (
          <label className="flex items-center gap-2 text-sm text-text-muted cursor-pointer">
            <input
              type="checkbox"
              data-testid="milestone-batch-select"
              checked={selected}
              onChange={(e) => onSelectChange?.(milestone.index, e.target.checked)}
              disabled={!onSelectChange}
              aria-label={`Select ${milestoneLabel} for batch approval`}
              className="h-4 w-4 cursor-pointer rounded accent-accent-soft disabled:cursor-not-allowed"
            />
            <span aria-hidden="true">{milestoneLabel}</span>
          </label>
        ) : (
          <p className="text-sm text-text-muted" aria-hidden="true">
            {milestoneLabel}
          </p>
        )}
        <p
          className="font-mono text-text-primary text-sm mt-1 truncate"
          aria-label={`${milestoneLabel} amount: ${displayAmount} ${amountSymbol}`}
        >
          {displayAmount} {amountSymbol}
        </p>
        {/* Amount field error */}
        {errors?.amount && (
          <p
            role="alert"
            aria-live="polite"
            data-testid="milestone-card-amount-error"
            className="mt-1 text-xs text-danger-soft"
          >
            {errors.amount}
          </p>
        )}

        {/* Progress bar — only shown for PartiallyReleased milestones */}
        {isPartiallyReleased && releasePercent !== null && (
          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-xs text-text-muted">
              <span>Released</span>
              <span
                data-testid="milestone-release-percent"
                aria-label={`${releasePercent}% released`}
                className="font-mono font-semibold text-partial"
              >
                {releasePercent}%
              </span>
            </div>
            {/* Track */}
            <div
              role="progressbar"
              aria-valuenow={releasePercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${milestoneLabel} release progress: ${releasePercent}% of funds released`}
              data-testid="milestone-progress-bar"
              className="relative h-2 w-full rounded-full bg-surface-field overflow-hidden"
            >
              {/* Fill */}
              <div
                data-testid="milestone-progress-fill"
                className="h-full rounded-full bg-partial transition-all duration-500"
                style={{ width: `${releasePercent}%` }}
              />
            </div>
            {/* Released amount vs total, in token units (Issue #824) */}
            <p className="text-xs text-text-muted font-mono">
              <span className="text-partial">
                {formatBaseUnits(milestone.releasedAmount ?? "0", { decimals: amountDecimals })}
              </span>
              {" / "}
              {displayAmount} {amountSymbol}
            </p>
          </div>
        )}
      </div>

      {/* Status badge + action buttons wrapper */}
      <div className="flex flex-col gap-3 items-end justify-center">
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-3">
          <div className="flex flex-col items-start gap-1">
            <span
              aria-label={`${milestoneLabel} status: ${milestone.status}`}
              data-testid="milestone-status-badge"
              className={`text-xs px-2 py-1 rounded-full border whitespace-nowrap transition-colors ${
                statusColor[milestone.status] ??
                "bg-surface-field text-text-muted border-border-subtle"
              }`}
            >
              {isPartiallyReleased ? "Partially Released" : milestone.status}
            </span>
            {/* Auto-release countdown for delivered milestones */}
            {milestone.status === "Delivered" && typeof autoReleaseDeadline === "number" && (
              <>
                <CountdownTimer
                  deadline={autoReleaseDeadline}
                  onElapsed={() => setLiveElapsed(true)}
                  warningThresholdMs={warningThresholdMs}
                  onWarningThreshold={() => setLiveWarning(true)}
                />
                {isWithinDeadlineWarning && (
                  <span
                    role="status"
                    aria-live="polite"
                    data-testid="milestone-deadline-warning"
                    aria-label={`${milestoneLabel} auto-release deadline approaching`}
                    className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border bg-warning-soft/10 text-warning-soft border-warning-soft/30"
                  >
                    <span aria-hidden="true">!</span> Deadline approaching
                  </span>
                )}
              </>
            )}
            {/* Status field error */}
            {errors?.status && (
              <p
                role="alert"
                aria-live="polite"
                data-testid="milestone-card-status-error"
                className="text-xs text-warning-soft"
              >
                {errors.status}
              </p>
            )}
          </div>

          {showDeliver && (
            <button
              data-testid="mark-delivered-button"
              onClick={() => onMarkDelivered?.(milestone.index)}
              disabled={!onMarkDelivered || escrowLocked || acceptancePending}
              aria-disabled={!onMarkDelivered || escrowLocked || acceptancePending}
              title={blockedTitle}
              aria-label={`Mark ${milestoneLabel} as delivered`}
              className={`${baseBtn} bg-info-soft text-surface-page font-medium hover:bg-info-soft/80 active:scale-[0.97] focus-visible:ring-info-soft disabled:hover:bg-info-soft disabled:active:scale-100`}
            >
              Mark Delivered
            </button>
          )}

          {isClient &&
            fundingMode === "PerMilestone" &&
            milestone.status === "Pending" &&
            !milestone.funded && (
              <button
                onClick={() => onFundMilestone?.(milestone.index)}
                disabled={!onFundMilestone || isFundMilestonePending || escrowLocked}
                aria-disabled={!onFundMilestone || isFundMilestonePending || escrowLocked}
                title={escrowLocked ? lockTooltip : undefined}
                aria-label={`Fund ${milestoneLabel}`}
                className={`${baseBtn} bg-amber-600 hover:bg-amber-500 text-white font-medium hover:bg-amber-500/90 active:scale-[0.97] focus-visible:ring-amber-soft disabled:hover:bg-amber-600 disabled:active:scale-100`}
              >
                {isFundMilestonePending ? "Funding…" : "Fund"}
              </button>
            )}

          {canApprove(milestone, isClient) && (
            <button
              onClick={() => {
                setPendingRelease({ kind: "approve", index: milestone.index });
                setIsReleaseConfirmOpen(true);
              }}
              disabled={!onApprove || escrowLocked}
              aria-disabled={!onApprove || escrowLocked}
              title={escrowLocked ? lockTooltip : undefined}
              aria-label={`Approve ${milestoneLabel}`}
              className={`${baseBtn} bg-success text-surface-page font-medium hover:bg-success/80 active:scale-[0.97] focus-visible:ring-success-soft disabled:hover:bg-success disabled:active:scale-100`}
            >
              Approve
            </button>
          )}

          {deliverableHash && (
            <div
              className="w-full mt-2 pt-2 border-t border-border-subtle flex flex-col gap-1 text-xs"
              data-testid="milestone-deliverable"
            >
              <span className="text-text-muted">Deliverable</span>
              <span
                className={`font-mono break-all text-text-primary ${
                  deliverableHashMatch === false ? "text-danger-soft" : "text-success-soft"
                }`}
                data-testid="milestone-deliverable-hash"
              >
                {deliverableHash}
              </span>
              {deliverableHashMatch === null ? (
                <span className="text-text-muted">hash on record</span>
              ) : deliverableHashMatch === true ? (
                <span className="text-success-soft">content matches hash</span>
              ) : (
                <span className="text-danger-soft">hash mismatch</span>
              )}
            </div>
          )}

          {isFreelancer &&
            milestone.status === "Delivered" &&
            (isDeadlineElapsed || claimEligibility.show) && (
              <button
                onClick={() => onClaimAutoRelease?.(milestone.index)}
                disabled={!onClaimAutoRelease || isClaimAutoReleasePending || escrowLocked}
                aria-disabled={!onClaimAutoRelease || isClaimAutoReleasePending || escrowLocked}
                title={escrowLocked ? lockTooltip : undefined}
                aria-label={`Claim auto-release for ${milestoneLabel}`}
                className={`${baseBtn} bg-success-soft text-surface-page font-medium hover:bg-success-soft/80 active:scale-[0.97] focus-visible:ring-success-soft disabled:hover:bg-success-soft disabled:active:scale-100`}
              >
                {isClaimAutoReleasePending ? "Claiming..." : "Claim Auto-Release"}
              </button>
            )}
          {isFreelancer &&
            milestone.status === "Delivered" &&
            !isDeadlineElapsed &&
            claimEligibility.show &&
            claimEligibility.deadlineUnknown && (
              <span className="text-xs text-text-muted">{CLAIM_UNKNOWN_DEADLINE_NOTE}</span>
            )}

          {showDispute && (
            <button
              data-testid="dispute-button"
              onClick={() => setIsDisputeModalOpen(true)}
              disabled={!onDispute || escrowLocked || acceptancePending}
              aria-disabled={!onDispute || escrowLocked || acceptancePending}
              title={blockedTitle}
              aria-label={`Dispute ${milestoneLabel}`}
              className={`${baseBtn} bg-danger text-text-primary hover:bg-danger/80 active:scale-[0.97] focus-visible:ring-danger-soft disabled:hover:bg-danger disabled:active:scale-100`}
            >
              Dispute
            </button>
          )}

          {(isClient || isFreelancer) && milestone.status === "Disputed" && onAddEvidence && (
            <button
              onClick={() => onAddEvidence(milestone.index)}
              disabled={escrowLocked || (evidenceState?.remainingSlots ?? 0) <= 0}
              aria-disabled={escrowLocked || (evidenceState?.remainingSlots ?? 0) <= 0}
              title={
                escrowLocked
                  ? lockTooltip
                  : (evidenceState?.remainingSlots ?? 0) <= 0
                    ? "No evidence slots remain"
                    : undefined
              }
              aria-label={`Add evidence to ${milestoneLabel} dispute`}
              className={`${baseBtn} bg-warning-soft text-surface-page font-medium hover:bg-warning-soft/80 active:scale-[0.97] focus-visible:ring-warning-soft disabled:hover:bg-warning-soft disabled:active:scale-100`}
            >
              {evidenceState && evidenceState.remainingSlots <= 0
                ? "Evidence full"
                : "Add evidence"}
            </button>
          )}
        </div>
      </div>

      {acceptancePending && acceptanceMessage && (showDeliver || showDispute) && (
        <p
          role="status"
          data-testid="milestone-acceptance-note"
          className="w-full text-xs text-warning-soft"
        >
          {acceptanceMessage}
        </p>
      )}

      {/* Submitted-evidence list (#1107): only on Disputed milestones, fetched when expanded. */}
      {milestone.status === "Disputed" && contractId && (
        <DisputeEvidenceList
          contractId={contractId}
          milestoneIndex={milestone.index}
          currentAddress={currentAddress}
        />
      )}

      {milestone.status === "Disputed" && evidenceState && (
        <p
          className="w-full text-xs text-text-muted"
          data-testid="milestone-evidence-slots"
          aria-label={`Evidence slots: ${evidenceState.submitted} submitted, ${evidenceState.remainingSlots} remaining`}
        >
          Dispute evidence: <span className="font-mono">{evidenceState.submitted} submitted</span> ·{" "}
          <span className="font-mono">
            {evidenceState.remainingSlots} slot{evidenceState.remainingSlots === 1 ? "" : "s"}{" "}
            remaining
          </span>
        </p>
      )}

      {/* Arbiter resolution panel — full-width row beneath the card summary */}
      {canResolveDispute(milestone, !!isArbiter) && (
        <ArbiterActionPanel
          milestoneIndex={milestone.index}
          displayAmount={`${displayAmount} ${amountSymbol}`}
          escrowAmount={unreleasedBalance(milestone)?.toString() ?? null}
          onResolve={onResolveDispute}
          isPending={isResolveDisputePending}
          resolveState={resolveDisputeState}
          feeBreakdown={feeBreakdown}
          feeLoading={isArbiterFeeLoading}
          amountDecimals={amountDecimals}
          amountSymbol={amountSymbol}
        />
      )}

      {/* The parties see the same split the arbiter sees (#900). */}
      {!isArbiter && (isClient || isFreelancer) && feeBreakdown && (
        <p
          data-testid="milestone-dispute-payout"
          className="w-full mt-1 pt-3 border-t border-border-subtle text-xs text-text-muted"
        >
          On resolution:{" "}
          <span className="font-mono">
            {formatBaseUnits(feeBreakdown.remaining.toString(), { decimals: amountDecimals })}{" "}
            {amountSymbol}
          </span>{" "}
          remaining · arbiter fee{" "}
          {feeBreakdown.fee !== null && feeBreakdown.feeBps !== null ? (
            <span className="font-mono">
              {formatBaseUnits(feeBreakdown.fee.toString(), { decimals: amountDecimals })}{" "}
              {amountSymbol} ({formatFeeBps(feeBreakdown.feeBps)})
            </span>
          ) : (
            <span>{isArbiterFeeLoading ? "loading…" : "unknown"}</span>
          )}{" "}
          · the side the arbiter rules for receives{" "}
          {feeBreakdown.payout !== null ? (
            <span className="font-mono">
              {formatBaseUnits(feeBreakdown.payout.toString(), { decimals: amountDecimals })}{" "}
              {amountSymbol}
            </span>
          ) : (
            <span>the remainder</span>
          )}
          .
        </p>
      )}

      {/* Partial release form — visible to client when milestone is Delivered or PartiallyReleased */}
      {isClient && ["Delivered", "PartiallyReleased"].includes(milestone.status) && (
        <div
          className="w-full mt-1 pt-3 border-t border-border-subtle flex flex-col gap-2"
          data-testid="partial-release-section"
        >
          {/* Remaining balance hint, in token units (Issue #824: no stroops) */}
          {milestone.releasedAmount && (
            <p className="text-xs text-text-muted">
              Released so far:{" "}
              <span className="font-mono">
                {formatBaseUnits(milestone.releasedAmount, { decimals: amountDecimals })}{" "}
                {amountSymbol}
              </span>
              {unreleasedBalance(milestone) !== null && (
                <>
                  {" · "}Remaining:{" "}
                  <span className="font-mono">
                    {formatBaseUnits(unreleasedBalance(milestone)!.toString(), {
                      decimals: amountDecimals,
                    })}{" "}
                    {amountSymbol}
                  </span>
                </>
              )}
            </p>
          )}

          <div className="flex flex-wrap items-start gap-2">
            <div className="flex flex-col gap-1 min-w-0 flex-1">
              <label
                htmlFor={`partial-amount-${milestone.index}`}
                className="text-xs text-text-muted sr-only"
              >
                {/* Issue #824: reference the token symbol, not stroops */}
                Release amount in {amountSymbol} for {milestoneLabel}
              </label>
              <input
                id={`partial-amount-${milestone.index}`}
                type="number"
                inputMode="decimal"
                min="0"
                step={amountStep}
                placeholder={`Amount in ${amountSymbol}`}
                value={partialAmount}
                onChange={(e) => {
                  setPartialAmount(e.target.value);
                  setPartialAmtError(null);
                }}
                disabled={isPartialReleasePending}
                aria-label={`Partial release amount for ${milestoneLabel}`}
                aria-describedby={
                  partialAmtError ? `partial-amt-err-${milestone.index}` : undefined
                }
                aria-invalid={!!partialAmtError}
                className="text-xs px-3 py-1.5 rounded-lg bg-surface-field border border-border-subtle text-text-primary placeholder:text-text-muted
                  focus:outline-none focus:ring-2 focus:ring-accent-soft focus:ring-offset-1 focus:ring-offset-surface-page
                  disabled:opacity-40 disabled:cursor-not-allowed
                  [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                data-testid="partial-amount-input"
              />
              {partialAmtError && (
                <p
                  id={`partial-amt-err-${milestone.index}`}
                  role="alert"
                  aria-live="polite"
                  data-testid="partial-amount-error"
                  className="text-xs text-danger-soft"
                >
                  {partialAmtError}
                </p>
              )}
            </div>

            <button
              onClick={handlePartialReleaseSubmit}
              disabled={isPartialReleasePending || !onPartialRelease || escrowLocked}
              aria-disabled={isPartialReleasePending || !onPartialRelease || escrowLocked}
              title={escrowLocked ? lockTooltip : undefined}
              aria-label={`Release partial amount for ${milestoneLabel}`}
              className={`${baseBtn} flex items-center gap-1.5 bg-accent-soft text-text-primary hover:bg-accent-soft/80 active:scale-[0.97] focus-visible:ring-accent-soft disabled:hover:bg-accent-soft disabled:active:scale-100`}
              data-testid="partial-release-btn"
            >
              {isPartialReleasePending && <ButtonSpinner />}
              {isPartialReleasePending ? "Releasing…" : "Release Partial Amount"}
            </button>
          </div>

          {/* Tx status banner for partial release */}
          <TxStatusBanner
            state={partialReleaseState}
            successMessage="Partial release submitted. Milestone updated."
          />
        </div>
      )}

      <DisputeRaiseModal
        isOpen={isDisputeModalOpen}
        onClose={() => setIsDisputeModalOpen(false)}
        milestoneIndex={milestone.index}
        amount={`${displayAmount} ${amountSymbol}`}
        onSubmit={() => {
          setIsDisputeModalOpen(false);
          onDispute?.(milestone.index);
        }}
      />

      {/* Confirmation modal for the irreversible approve / partial release actions */}
      {isReleaseConfirmOpen && pendingRelease && (
        <ReleaseConfirmModal
          isOpen
          onClose={() => {
            setIsReleaseConfirmOpen(false);
            setPendingRelease(null);
          }}
          onConfirm={handleConfirmRelease}
          action={pendingRelease.kind === "approve" ? "approve" : "partial-release"}
          amountStroops={
            pendingRelease.kind === "approve"
              ? (unreleasedBalance(milestone)?.toString() ?? "0")
              : (pendingRelease.amount ?? "")
          }
          decimals={amountDecimals}
          symbol={amountSymbol}
          recipientAddress={freelancerAddress ?? null}
          remainingBalanceStroops={
            pendingRelease.kind === "approve"
              ? "0"
              : pendingRelease.amount != null
                ? (() => {
                    const remaining = unreleasedBalance(milestone);
                    return remaining !== null && pendingRelease.amount != null
                      ? (remaining - BigInt(pendingRelease.amount)).toString()
                      : null;
                  })()
                : null
          }
          isConfirming={false}
        />
      )}
    </div>
  );
}
