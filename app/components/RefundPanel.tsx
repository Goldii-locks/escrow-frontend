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
  );
}
