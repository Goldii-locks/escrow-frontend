"use client";

import ButtonSpinner from "./ButtonSpinner";

export type RefundConfirmType = "withdraw_unaccepted" | "reclaim_overdue";

export interface RefundConfirmModalProps {
  isOpen: boolean;
  type: RefundConfirmType;
  amount: string;
  decimals?: number;
  symbol?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isConfirming?: boolean;
}

const DEFAULT_DECIMALS = 7;
const DEFAULT_SYMBOL = "XLM";

function formatAmount(amount: string, decimals: number, symbol: string): string {
  const numeric = BigInt(amount);
  const divisor = BigInt(10 ** decimals);
  const whole = (numeric / divisor).toString();
  const fraction = (numeric % divisor).toString().padStart(decimals, "0");
  return `${whole}.${fraction} ${symbol}`;
}

const config: Record<
  RefundConfirmType,
  { title: string; note: string; buttonLabel: string }
> = {
  withdraw_unaccepted: {
    title: "Withdraw Unaccepted Funds",
    note: "The freelancer has not accepted this milestone. Withdrawing returns the funds to your wallet.",
    buttonLabel: "Withdraw Funds",
  },
  reclaim_overdue: {
    title: "Reclaim Overdue Milestone",
    note: "This milestone is past the grace period. Reclaiming returns the unaccepted funds to your wallet.",
    buttonLabel: "Reclaim Funds",
  },
};

export default function RefundConfirmModal({
  isOpen,
  type,
  amount,
  decimals = DEFAULT_DECIMALS,
  symbol = DEFAULT_SYMBOL,
  onConfirm,
  onCancel,
  isConfirming = false,
}: RefundConfirmModalProps) {
  if (!isOpen) return null;

  const { title, note, buttonLabel } = config[type];
  const formatted = formatAmount(amount, decimals, symbol);

  return (
    <div
      data-testid="refund-confirm-modal"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
    >
      <div
        data-testid="refund-confirm-modal-panel"
        className="rounded-xl border border-border-subtle bg-surface-card p-6 max-w-md w-full mx-4"
      >
        <h2 data-testid="refund-confirm-modal-title" className="text-base font-semibold text-text-primary mb-1">
          {title}
        </h2>
        <p data-testid="refund-confirm-modal-note" className="text-sm text-text-muted mb-4">
          {note}
        </p>
        <p data-testid="refund-confirm-modal-amount" className="text-sm font-mono text-text-primary mb-6">
          {formatted}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isConfirming}
            data-testid="refund-confirm-modal-cancel"
            className="flex-1 items-center justify-center border border-border-subtle bg-surface-field px-4 py-2 text-sm text-text-primary disabled:opacity-50 disabled:cursor-not-allowed hover:border-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isConfirming}
            data-testid="refund-confirm-modal-confirm"
            className="flex-1 items-center justify-center gap-2 border border-border-subtle bg-accent px-4 py-2 text-sm text-text-primary disabled:opacity-50 disabled:cursor-not-allowed hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
          >
            {isConfirming && <ButtonSpinner className="h-3.5 w-3.5" />}
            {isConfirming ? "Processing…" : buttonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
