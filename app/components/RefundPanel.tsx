"use client";

import { useState } from "react";

export const NOW = Date.now();

const WITHDRAW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export interface RefundMilestone {
  index: number;
  amount: string;
  releasedAmount: string;
  status: string[];
  accepted: boolean;
  createdAt: number;
}

export interface RefundPanelProps {
  isClient: boolean;
  isFunded: boolean;
  milestones: RefundMilestone[];
  onWithdrawUnaccepted: () => void;
  onReclaimOverdue: (milestoneIndex: number) => void;
}

function msToTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export default function RefundPanel({
  isClient,
  isFunded,
  milestones,
  onWithdrawUnaccepted,
  onReclaimOverdue,
}: RefundPanelProps) {
  const [now] = useState<number>(() => Date.now());

  if (!isClient) return null;

  if (!isFunded) {
    return (
      <div
        data-testid="refund-panel-not-funded"
        className="rounded-xl border border-border-subtle bg-surface-card p-6 space-y-2"
      >
        <h3 className="text-base font-semibold text-text-primary">
          Refunds
        </h3>
        <p className="text-sm text-text-muted">
          This job has not been funded yet. Refund options will appear once
          funds are in escrow.
        </p>
      </div>
    );
  }

  const allAccepted = milestones.every((m) => m.accepted);
  const firstCreatedAt = milestones[0]?.createdAt ?? now;
  const timeSinceStart = now - firstCreatedAt;
  const withdrawEligible = timeSinceStart >= WITHDRAW_WINDOW_MS;
  const overdueMilestones = milestones.filter(
    (m) => !m.accepted && now - m.createdAt >= WITHDRAW_WINDOW_MS,
  );

  return (
    <div
      data-testid="refund-panel"
      className="rounded-xl border border-border-subtle bg-surface-card p-6 space-y-6"
    >
      <h3 className="text-base font-semibold text-text-primary">
        Refunds
      </h3>

      {!allAccepted && (
        <div
          data-testid="refund-panel-withdraw-unaccepted"
          className="rounded-lg border border-border-subtle bg-surface-field p-4 space-y-2"
        >
          {withdrawEligible ? (
            <button
              type="button"
              onClick={onWithdrawUnaccepted}
              data-testid="refund-withdraw-button"
              className="w-full items-center justify-center gap-2 border border-border-subtle bg-surface-field px-4 py-2 text-sm text-text-primary hover:border-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
            >
              Withdraw Unaccepted Funds
            </button>
          ) : (
            <div
              data-testid="refund-withdraw-timer"
              className="text-sm text-text-muted"
            >
              Available in {msToTime(WITHDRAW_WINDOW_MS - timeSinceStart)}
            </div>
          )}
        </div>
      )}

      {overdueMilestones.length > 0 && (
        <div
          data-testid="refund-panel-reclaim-overdue"
          className="rounded-lg border border-border-subtle bg-surface-field p-4 space-y-2"
        >
          <h4 className="text-sm font-semibold text-text-primary">
            Reclaim Overdue
          </h4>
          {overdueMilestones.map((m) => (
            <div
              key={m.index}
              data-testid={`refund-reclaim-${m.index}`}
              className="flex items-center justify-between gap-2"
            >
              <span className="text-sm text-text-primary">
                Milestone {m.index + 1} — {m.amount}
              </span>
              <button
                type="button"
                onClick={() => onReclaimOverdue(m.index)}
                data-testid={`refund-reclaim-button-${m.index}`}
                className="items-center justify-center gap-2 border border-border-subtle bg-surface-field px-3 py-1.5 text-xs text-text-primary hover:border-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
              >
                Reclaim
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
import { useMemo } from "react";
import { formatBaseUnits } from "@/app/lib/amounts";
import {
  getReclaimOverdueEligibility,
  getWithdrawUnacceptedEligibility,
  WITHDRAW_UNACCEPTED_WINDOW_MS,
} from "@/app/lib/milestone_actions";
import { type Job } from "@/app/lib/api_schemas";

export interface RefundPanelProps {
  /** The job (detail) whose refunds are being managed. */
  job: Job;
  /** Connected wallet address. */
  address: string | null;
  /** True when the viewer is the job's client. */
  isClient: boolean;
  /** Callback when a refund action is confirmed: (kind, milestoneIndex|null, amountStroops). */
  onRefund: (
    kind: "withdraw_unaccepted" | "reclaim_overdue",
    milestoneIndex: number | null,
    amountStroops: string
  ) => void;
  /** Whether a refund transaction is in flight. */
  isRefundPending?: boolean;
  /** Error message from the last refund attempt. */
  refundError?: string | null;
}

const NOW = Date.now();

function toMs(value: number | string | null | undefined): number | null {
  if (value == null) return null;
  const n = typeof value === "string" ? Number(value) : value;
  return Number.isFinite(n) ? n : null;
}

/** Sum the stroop amounts of all milestones on the job. */
function jobTotalStroops(job: Job): string {
  let total = BigInt(0);
  for (const m of job.milestones ?? []) {
    try {
      total += BigInt(m.amount);
    } catch {
      // ignore unparseable amounts
    }
  }
  return total.toString();
}

export default function RefundPanel({
  job,
  address,
  isClient,
  onRefund,
  isRefundPending = false,
  refundError = null,
}: RefundPanelProps) {
  const funded = job.funded === true;
  const milestoneCount = job.milestoneCount ?? job.milestones?.length ?? 0;
  const acceptedCount = job.acceptedCount ?? 0;
  const fundedMs = toMs(job.fundedAt);

  const withdrawEligibility = useMemo(
    () =>
      getWithdrawUnacceptedEligibility({
        funded,
        acceptedCount,
        milestoneCount,
        fundedAt: fundedMs ?? undefined,
        now: NOW,
      }),
    [funded, acceptedCount, milestoneCount, fundedMs]
  );

  const reclaimable = useMemo(() => {
    const now = NOW;
    return (job.milestones ?? [])
      .map((m) => {
        const eligibility = getReclaimOverdueEligibility({
          status: m.status,
          funded: m.funded,
          dueAt: m.dueAt ?? undefined,
          now,
        });
        const amountStroops = m.amount;
        return { ...m, eligibility, amountStroops };
      })
      .filter((e) => e.eligibility.eligible);
  }, [job.milestones]);

  if (!isClient) return null;
  if (!funded) {
    return (
      <section
        className="rounded-xl border border-border-subtle bg-surface-field p-4 sm:p-5"
        data-testid="refund-panel-not-funded"
      >
        <h3 className="text-sm font-semibold text-text-secondary mb-2">Refunds</h3>
        <p className="text-xs text-text-muted">
          Refunds become available once the escrow is funded.
        </p>
      </section>
    );
  }

  return (
    <section
      className="rounded-xl border border-border-subtle bg-surface-field p-4 sm:p-5"
      data-testid="refund-panel"
    >
      <h3 className="text-sm font-semibold text-text-secondary mb-3">Refunds</h3>

      {/* Withdraw unaccepted */}
      <div
        className="mb-4 rounded-lg border p-3 sm:p-4"
        data-testid="refund-panel-withdraw-unaccepted"
        aria-expanded={withdrawEligibility.eligible}
      >
        <div className="flex items-start justify-between gap-2 mb-1">
          <h4 className="text-xs font-semibold text-text-primary">Withdraw unaccepted</h4>
          {withdrawEligibility.windowPassed === false && fundedMs != null && (
            <span className="text-xs text-text-muted" data-testid="refund-panel-withdraw-timer">
              Available in{" "}
              <span className="font-mono">
                {Math.ceil((WITHDRAW_UNACCEPTED_WINDOW_MS - (NOW - fundedMs)) / 1000 / 60)} min
              </span>
            </span>
          )}
        </div>
        <p className="text-xs text-text-muted mb-2">
          Return the full deposit if the freelancer or arbiter has not accepted within 7 days of
          funding. Amount:{" "}
          <span className="font-mono text-text-primary" data-testid="refund-panel-withdraw-amount">
            {formatBaseUnits(jobTotalStroops(job), { decimals: job.tokenDecimals ?? 7 })}{" "}
            {job.tokenSymbol ?? "XLM"}
          </span>
        </p>
        <button
          type="button"
          disabled={!withdrawEligibility.eligible || isRefundPending || !address}
          aria-disabled={!withdrawEligibility.eligible || isRefundPending || !address}
          data-testid="refund-panel-withdraw-button"
          onClick={() =>
            withdrawEligibility.eligible && address
              ? onRefund("withdraw_unaccepted", null, jobTotalStroops(job))
              : null
          }
          className="w-full text-xs px-3 py-1.5 rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isRefundPending
            ? "Submitting…"
            : withdrawEligibility.eligible
              ? "Withdraw"
              : "Not yet available"}
        </button>
        {!withdrawEligibility.eligible && funded && (
          <p className="mt-1 text-xs text-text-muted">
            {!withdrawEligibility.windowPassed
              ? "Wait for the 7-day acceptance window to pass."
              : withdrawEligibility.fullyAccepted
                ? "All milestones have been accepted."
                : "The escrow must be funded."}
          </p>
        )}
      </div>

      {/* Reclaim overdue milestones */}
      <div data-testid="refund-panel-reclaimable">
        <h4 className="text-xs font-semibold text-text-secondary mb-2">Reclaim overdue</h4>
        <p className="text-xs text-text-muted mb-3">
          Claim back funds for milestones that are still undelivered one day after their due date.
        </p>
        {reclaimable.length === 0 ? (
          <p className="text-xs text-text-muted" data-testid="refund-panel-reclaim-empty">
            No overdue milestones to reclaim.
          </p>
        ) : (
          reclaimable.map((m) => {
            const msRemaining = m.eligibility.msRemaining ?? 0;
            return (
              <div
                key={m.index}
                className="rounded-lg border border-border-subtle bg-surface-card p-2 sm:p-3 mb-2"
                data-testid={`refund-panel-reclaim-${m.index}`}
              >
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div>
                    <h5 className="text-xs font-semibold text-text-primary">
                      Milestone {m.index + 1}
                    </h5>
                    <p className="text-[10px] text-text-muted">
                      {formatBaseUnits(m.amountStroops, { decimals: job.tokenDecimals ?? 7 })}{" "}
                      {job.tokenSymbol ?? "XLM"}
                    </p>
                  </div>
                  {m.eligibility.msRemaining != null && m.eligibility.msRemaining > 0 && (
                    <span
                      className="text-xs text-text-muted"
                      data-testid={`refund-panel-reclaim-timer-${m.index}`}
                    >
                      Available in {Math.ceil(msRemaining / 1000 / 60)} min
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isRefundPending || !address}
                  aria-disabled={isRefundPending || !address}
                  data-testid={`refund-panel-reclaim-button-${m.index}`}
                  onClick={() =>
                    address ? onRefund("reclaim_overdue", m.index, m.amountStroops) : null
                  }
                  className="w-full text-xs px-3 py-1.5 rounded-lg bg-accent text-text-primary hover:bg-accent/90 transition disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isRefundPending ? "Submitting…" : "Reclaim"}
                </button>
              </div>
            );
          })
        )}
      </div>

      {refundError && (
        <div
          data-testid="refund-panel-error"
          role="alert"
          aria-live="assertive"
          className="mt-3 rounded-lg border border-danger bg-danger/20 px-3 py-2 text-xs text-danger-soft"
        >
          {refundError}
        </div>
      )}

      {/* Confirm modal is rendered by the parent; this panel only triggers it. */}
    </section>
  );
}
