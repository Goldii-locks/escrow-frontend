"use client";

import { useId, useState } from "react";
import { validateAccountAddress } from "@/app/(app)/create/validation";
import type { ActionState } from "@/app/hooks/useActionStates";
import ButtonSpinner from "@/app/components/ButtonSpinner";
import TxStatusBanner from "@/app/components/TxStatusBanner";

export interface WithdrawToPanelProps {
  /** True when the viewer is the job's freelancer (the only party shown this panel). */
  isFreelancer: boolean;
  /** Calls `withdraw(caller)`. */
  onWithdraw: () => void;
  /** Calls `withdraw_to(caller, recipient)`. */
  onWithdrawTo: (recipient: string) => void;
  /** Whether a withdraw transaction (either kind) is in flight. */
  isWithdrawPending?: boolean;
  /** Transaction state for the withdraw call; shown once it leaves `idle`. */
  withdrawState?: ActionState | null;
}

const btn =
  "inline-flex items-center justify-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-all " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page " +
  "disabled:opacity-40 disabled:cursor-not-allowed";

/**
 * Freelancer-only withdraw panel (#1063). Offers `withdraw` (to the caller's
 * own connected address) and `withdraw_to` (to a chosen recipient), both via
 * the usual build-tx/submit flow. The backend does not allow either method
 * yet (#1154), so the error state here is expected until that lands.
 */
export default function WithdrawToPanel({
  isFreelancer,
  onWithdraw,
  onWithdrawTo,
  isWithdrawPending = false,
  withdrawState = null,
}: WithdrawToPanelProps) {
  const inputId = useId();
  const [toOpen, setToOpen] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"self" | "other" | null>(null);

  if (!isFreelancer) return null;

  function handleStartWithdrawTo() {
    const trimmed = recipient.trim();
    const error = trimmed ? validateAccountAddress(trimmed) || null : "This field is required.";
    setInputError(error);
    if (error) return;
    setConfirming("other");
  }

  function handleConfirm() {
    if (confirming === "self") {
      setConfirming(null);
      onWithdraw();
      return;
    }
    const trimmed = recipient.trim();
    setConfirming(null);
    onWithdrawTo(trimmed);
  }

  return (
    <section
      data-testid="withdraw-to-panel"
      aria-label="Withdraw"
      className="rounded-xl border border-border-subtle bg-surface-field p-4 sm:p-5 space-y-3"
    >
      <h3 className="text-sm font-semibold text-text-secondary">Withdraw</h3>

      {confirming ? (
        <div
          data-testid="withdraw-to-confirm"
          role="group"
          aria-label="Confirm withdrawal"
          className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-card p-3 text-xs"
        >
          <p className="text-text-secondary">
            {confirming === "self"
              ? "Withdraw your available balance to your connected wallet?"
              : (
                <>
                  Withdraw your available balance to{" "}
                  <span className="font-mono text-text-primary">{recipient.trim()}</span>?
                </>
              )}
          </p>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setConfirming(null)}
              className={`${btn} border border-border-subtle bg-surface-card text-text-primary focus-visible:ring-accent-soft`}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="withdraw-to-confirm-button"
              onClick={handleConfirm}
              className={`${btn} bg-success text-surface-page hover:bg-success/80 focus-visible:ring-success-soft`}
            >
              Confirm withdrawal
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-text-muted">Withdraw to your connected wallet.</p>
            <button
              type="button"
              data-testid="withdraw-button"
              onClick={() => setConfirming("self")}
              disabled={isWithdrawPending}
              className={`${btn} bg-accent-soft text-text-primary hover:bg-accent-soft/80 focus-visible:ring-accent-soft`}
            >
              {isWithdrawPending && <ButtonSpinner />}
              {isWithdrawPending ? "Withdrawing…" : "Withdraw"}
            </button>
          </div>

          <div className="text-xs">
            <button
              type="button"
              data-testid="withdraw-to-toggle"
              onClick={() => setToOpen((open) => !open)}
              aria-expanded={toOpen}
              className="text-text-muted underline-offset-2 hover:underline hover:text-text-secondary"
            >
              {toOpen ? "Hide withdraw to a different address" : "Withdraw to a different address?"}
            </button>
          </div>

          {toOpen && (
            <div
              data-testid="withdraw-to-panel-expanded"
              className="rounded-lg border border-border-subtle bg-surface-card p-3 space-y-2"
            >
              <label htmlFor={inputId} className="block text-xs text-text-muted">
                Recipient address
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id={inputId}
                  type="text"
                  data-testid="withdraw-to-input"
                  value={recipient}
                  onChange={(e) => {
                    setRecipient(e.target.value);
                    setInputError(null);
                  }}
                  placeholder="Recipient address (G… or C…)"
                  spellCheck={false}
                  disabled={isWithdrawPending}
                  aria-invalid={!!inputError}
                  aria-describedby={inputError ? `${inputId}-error` : undefined}
                  className="min-w-0 flex-1 font-mono text-xs px-3 py-1.5 rounded-lg bg-surface-field border border-border-subtle text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft"
                />
                <button
                  type="button"
                  data-testid="withdraw-to-start"
                  onClick={handleStartWithdrawTo}
                  disabled={isWithdrawPending}
                  className={`${btn} border border-border-subtle bg-surface-field text-text-primary focus-visible:ring-accent-soft`}
                >
                  Withdraw to address
                </button>
              </div>
              {inputError && (
                <p id={`${inputId}-error`} role="alert" className="text-xs text-danger-soft">
                  {inputError}
                </p>
              )}
            </div>
          )}
        </>
      )}

      {withdrawState && withdrawState.phase !== "idle" && (
        <TxStatusBanner state={withdrawState} successMessage="Withdrawal submitted." />
      )}
    </section>
  );
}
