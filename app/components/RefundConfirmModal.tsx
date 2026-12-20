"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { formatBaseUnits } from "@/app/lib/amounts";
import ButtonSpinner from "./ButtonSpinner";

export interface RefundConfirmModalProps {
  /** Whether the modal is visible. */
  isOpen: boolean;
  /** Called when the user dismisses the modal. */
  onClose: () => void;
  /** Called when the user confirms the refund. */
  onConfirm: () => void;
  /** Refund action being confirmed. */
  action: "withdraw_unaccepted" | "reclaim_overdue";
  /** Amount being returned, in stroops. */
  amountStroops: string;
  /** Token decimals used to render the human-readable amount. */
  decimals?: number;
  /** Token symbol used to render the human-readable amount. */
  symbol?: string;
  /** Whether the confirm action is in flight. */
  isConfirming?: boolean;
}

const ACTION_COPY: Record<
  "withdraw_unaccepted" | "reclaim_overdue",
  { title: string; confirmLabel: string; note: string }
> = {
  withdraw_unaccepted: {
    title: "Confirm Withdraw Unaccepted",
    confirmLabel: "Withdraw Funds",
    note: "This returns the escrow deposit to you because the freelancer or arbiter has not accepted within 7 days of funding.",
  },
  reclaim_overdue: {
    title: "Confirm Reclaim Overdue",
    confirmLabel: "Reclaim Funds",
    note: "This returns the funds for an overdue, undelivered milestone to you.",
  },
};

/**
 * Focusable descendants of the dialog, used to place initial focus and to
 * keep Tab cycling inside the overlay (#1051).
 */
const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

export default function RefundConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  action,
  amountStroops,
  decimals = 7,
  symbol = "XLM",
  isConfirming = false,
}: RefundConfirmModalProps) {
  const copy = ACTION_COPY[action];
  const amountHuman = formatBaseUnits(amountStroops, { decimals });

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  // On open (#1051): remember the opener and move focus into the dialog so
  // keyboard users land on its controls instead of the page behind the
  // overlay. On close or unmount, return focus to the opener.
  useEffect(() => {
    if (!isOpen) return;
    const active = document.activeElement;
    previouslyFocusedRef.current = active instanceof HTMLElement ? active : null;
    const dialog = dialogRef.current;
    if (dialog) {
      const firstControl = dialog.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (firstControl ?? dialog).focus();
    }
    return () => {
      const opener = previouslyFocusedRef.current;
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [isOpen]);

  // Escape dismisses the dialog unless an action is in flight; Tab and
  // Shift+Tab wrap inside the dialog instead of reaching the page behind it.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      if (!isConfirming) onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    const inside = active instanceof Node && dialog.contains(active);
    if (event.shiftKey) {
      if (!inside || active === first) {
        event.preventDefault();
        last.focus();
      }
    } else if (!inside || active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      ref={dialogRef}
      data-testid="refund-confirm-modal"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 sm:p-6"
    >
      <div
        data-testid="refund-confirm-modal-panel"
        className="w-full sm:max-w-lg rounded-xl border border-border-subtle bg-surface-card p-6 sm:p-8 shadow-lg"
      >
        <h2
          data-testid="refund-confirm-modal-title"
          className="text-lg font-semibold text-text-primary mb-1"
        >
          {copy.title}
        </h2>

        <p data-testid="refund-confirm-modal-note" className="mb-4 text-sm text-text-secondary">
          {copy.note}
        </p>

        <dl data-testid="refund-confirm-modal-summary" className="mb-4 space-y-2 text-sm">
          <div className="flex justify-between border-b border-border-subtle pb-1">
            <dt className="text-text-muted">Action</dt>
            <dd data-testid="refund-confirm-modal-action" className="font-mono text-text-primary">
              {action.replace("_", " ")}
            </dd>
          </div>
          <div className="flex justify-between border-b border-border-subtle pb-1">
            <dt className="text-text-muted">Amount returned</dt>
            <dd data-testid="refund-confirm-modal-amount" className="font-mono text-text-primary">
              {amountHuman} {symbol}
            </dd>
          </div>
        </dl>

        <div
          data-testid="refund-confirm-modal-actions"
          className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3"
        >
          <button
            type="button"
            onClick={onClose}
            disabled={isConfirming}
            data-testid="refund-confirm-modal-cancel"
            className="min-h-[44px] px-4 py-2 rounded-lg border border-border-subtle bg-surface-field text-text-primary hover:bg-surface-card/50 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isConfirming}
            data-testid="refund-confirm-modal-confirm"
            className="min-h-[44px] px-4 py-2 rounded-lg bg-accent text-text-primary hover:bg-accent/90 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isConfirming && <ButtonSpinner className="h-4 w-4" />}
            {isConfirming ? "Submitting…" : copy.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
