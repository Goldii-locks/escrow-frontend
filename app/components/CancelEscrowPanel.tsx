"use client";

import { useState } from "react";
import type { ActionState } from "@/app/hooks/useActionStates";
import ButtonSpinner from "@/app/components/ButtonSpinner";
import TxStatusBanner from "@/app/components/TxStatusBanner";
import type { EscrowLockKind } from "@/app/lib/escrow_lock_state";

export interface CancelEscrowPanelProps {
  /** True when the viewer is this job's client. */
  isClient: boolean;
  /** True when the viewer is this job's freelancer. */
  isFreelancer: boolean;
  /** The job's current lock state; the panel hides once cancellation is already locked in. */
  lockKind: EscrowLockKind;
  /** Calls `cancel_escrow(caller)`; resolves to the tx hash or null. */
  onCancel: () => Promise<string | null>;
  /** Calls `revoke_cancel_approval(caller)`; resolves to the tx hash or null. */
  onRevoke: () => Promise<string | null>;
  cancelState: ActionState;
  revokeState: ActionState;
  isCancelPending: boolean;
  isRevokePending: boolean;
}

const btn =
  "inline-flex items-center justify-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-all " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page " +
  "disabled:opacity-40 disabled:cursor-not-allowed";

/**
 * Lets either party start or withdraw a mutual cancellation (#1059).
 *
 * The job schema has no per-party cancel-approval flag (only the combined
 * `cancelLocked`, set once BOTH parties have approved), so this panel cannot
 * tell whether the viewer has already called `cancel_escrow` themselves. It
 * therefore offers both actions side by side rather than switching between
 * them — the contract itself is the source of truth for which one currently
 * applies, and its rejection (mapped through errors.ts) tells the user which
 * state they were actually in.
 */
export default function CancelEscrowPanel({
  isClient,
  isFreelancer,
  lockKind,
  onCancel,
  onRevoke,
  cancelState,
  revokeState,
  isCancelPending,
  isRevokePending,
}: CancelEscrowPanelProps) {
  const [confirming, setConfirming] = useState<"cancel" | "revoke" | null>(null);

  if (!isClient && !isFreelancer) return null;
  // Once both parties have approved, the escrow is waiting on the admin to
  // settle it — neither cancel_escrow nor revoke_cancel_approval has
  // anything left to do.
  if (lockKind === "cancel_locked") return null;

  async function handleConfirm(kind: "cancel" | "revoke") {
    setConfirming(null);
    if (kind === "cancel") await onCancel();
    else await onRevoke();
  }

  return (
    <section
      data-testid="cancel-escrow-panel"
      aria-label="Mutual cancellation"
      className="rounded-xl border border-border-subtle bg-surface-field p-4 sm:p-5 space-y-3"
    >
      <h3 className="text-sm font-semibold text-text-secondary">Mutual cancellation</h3>
      <p className="text-xs text-text-muted">
        Either party can propose cancelling this escrow. Once both the client and the freelancer
        have agreed, the admin settles it. You can withdraw your own agreement any time before
        that happens.
      </p>

      <div className="flex flex-wrap gap-2">
        {confirming === "cancel" ? (
          <div
            data-testid="cancel-escrow-confirm"
            role="group"
            aria-label="Confirm cancellation request"
            className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-card p-3 text-xs w-full"
          >
            <p className="text-text-secondary">
              Agree to cancel this escrow? The other party must also agree before it is settled.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirming(null)}
                className={`${btn} border border-border-subtle bg-surface-card text-text-primary focus-visible:ring-accent-soft`}
              >
                Back
              </button>
              <button
                type="button"
                data-testid="cancel-escrow-confirm-button"
                onClick={() => void handleConfirm("cancel")}
                className={`${btn} bg-danger text-white hover:opacity-90 focus-visible:ring-danger`}
              >
                Confirm
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            data-testid="cancel-escrow-button"
            onClick={() => setConfirming("cancel")}
            disabled={isCancelPending}
            className={`${btn} bg-danger text-white hover:opacity-90 focus-visible:ring-danger`}
          >
            {isCancelPending && <ButtonSpinner />}
            {isCancelPending ? "Submitting…" : "Agree to cancel"}
          </button>
        )}

        {confirming === "revoke" ? (
          <div
            data-testid="revoke-cancel-confirm"
            role="group"
            aria-label="Confirm withdrawal"
            className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-card p-3 text-xs w-full"
          >
            <p className="text-text-secondary">Withdraw your agreement to cancel this escrow?</p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirming(null)}
                className={`${btn} border border-border-subtle bg-surface-card text-text-primary focus-visible:ring-accent-soft`}
              >
                Back
              </button>
              <button
                type="button"
                data-testid="revoke-cancel-confirm-button"
                onClick={() => void handleConfirm("revoke")}
                className={`${btn} bg-surface-raised text-text-primary hover:bg-surface-raised/80 focus-visible:ring-accent-soft`}
              >
                Confirm
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            data-testid="revoke-cancel-button"
            onClick={() => setConfirming("revoke")}
            disabled={isRevokePending}
            className={`${btn} border border-border-subtle bg-surface-card text-text-primary hover:bg-surface-raised focus-visible:ring-accent-soft`}
          >
            {isRevokePending && <ButtonSpinner />}
            {isRevokePending ? "Submitting…" : "Withdraw my agreement"}
          </button>
        )}
      </div>

      {cancelState.phase !== "idle" && (
        <TxStatusBanner state={cancelState} successMessage="Cancellation agreement recorded." />
      )}
      {revokeState.phase !== "idle" && (
        <TxStatusBanner state={revokeState} successMessage="Cancellation agreement withdrawn." />
      )}
    </section>
  );
}
