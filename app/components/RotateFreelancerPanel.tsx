"use client";

import { useId, useState } from "react";
import { validateAccountAddress } from "@/app/(app)/create/validation";
import type { ActionState } from "@/app/hooks/useActionStates";
import ButtonSpinner from "@/app/components/ButtonSpinner";
import TxStatusBanner from "@/app/components/TxStatusBanner";

export interface RotateFreelancerPanelProps {
  /** Current freelancer address, shown for reference. */
  currentFreelancer: string;
  /**
   * True when the viewer is the job's client. Recovery from a lost or
   * compromised freelancer key can't be authorized by the freelancer side
   * itself, and this frontend has no separate admin role to gate on, so the
   * client is the party shown this panel (#1062 — see report for the
   * authorization caveat).
   */
  isClient: boolean;
  /** Calls `rotate_freelancer(new_freelancer)`. */
  onRotate: (newFreelancer: string) => void;
  /** Whether a rotate transaction is in flight. */
  isRotatePending?: boolean;
  /** Transaction state for the rotate call; shown once it leaves `idle`. */
  rotateState?: ActionState | null;
}

const btn =
  "inline-flex items-center justify-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-all " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page " +
  "disabled:opacity-40 disabled:cursor-not-allowed";

/**
 * "Rotate freelancer address" panel (#1062) for recovering a lost or
 * compromised freelancer key. Calls the contract's `rotate_freelancer`
 * through the usual build-tx/submit flow; the backend does not allow this
 * method yet (#1154), so the error state here is expected until that lands.
 */
export default function RotateFreelancerPanel({
  currentFreelancer,
  isClient,
  onRotate,
  isRotatePending = false,
  rotateState = null,
}: RotateFreelancerPanelProps) {
  const inputId = useId();
  const [newFreelancer, setNewFreelancer] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!isClient) return null;

  function handleStart() {
    const trimmed = newFreelancer.trim();
    const error = trimmed ? validateAccountAddress(trimmed) || null : "This field is required.";
    setInputError(error);
    if (error) return;
    setConfirming(true);
  }

  function handleConfirm() {
    const trimmed = newFreelancer.trim();
    setConfirming(false);
    onRotate(trimmed);
  }

  return (
    <section
      data-testid="rotate-freelancer-panel"
      aria-label="Rotate freelancer address"
      className="rounded-xl border border-border-subtle bg-surface-field p-4 sm:p-5 space-y-2"
    >
      <h3 className="text-sm font-semibold text-text-secondary">Rotate freelancer address</h3>
      <p className="text-xs text-text-muted">
        Use this if the freelancer&apos;s key is lost or compromised. Current freelancer:{" "}
        <span className="font-mono text-text-primary" data-testid="rotate-freelancer-current">
          {currentFreelancer}
        </span>
      </p>

      {confirming ? (
        <div
          data-testid="rotate-freelancer-confirm"
          role="group"
          aria-label="Confirm freelancer rotation"
          className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-card p-3 text-xs"
        >
          <p className="text-text-secondary">
            Set the freelancer to{" "}
            <span className="font-mono text-text-primary">{newFreelancer.trim()}</span>? This cannot
            be undone from this panel.
          </p>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className={`${btn} border border-border-subtle bg-surface-card text-text-primary focus-visible:ring-accent-soft`}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="rotate-freelancer-confirm-button"
              onClick={handleConfirm}
              className={`${btn} bg-success text-surface-page hover:bg-success/80 focus-visible:ring-success-soft`}
            >
              Confirm rotation
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <label htmlFor={inputId} className="sr-only">
            New freelancer address
          </label>
          <input
            id={inputId}
            type="text"
            data-testid="rotate-freelancer-input"
            value={newFreelancer}
            onChange={(e) => {
              setNewFreelancer(e.target.value);
              setInputError(null);
            }}
            placeholder="New freelancer address (G… or C…)"
            spellCheck={false}
            disabled={isRotatePending}
            aria-invalid={!!inputError}
            aria-describedby={inputError ? `${inputId}-error` : undefined}
            className="min-w-0 flex-1 font-mono text-xs px-3 py-1.5 rounded-lg bg-surface-field border border-border-subtle text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft"
          />
          <button
            type="button"
            data-testid="rotate-freelancer-start"
            onClick={handleStart}
            disabled={isRotatePending}
            className={`${btn} bg-accent-soft text-text-primary hover:bg-accent-soft/80 focus-visible:ring-accent-soft`}
          >
            {isRotatePending && <ButtonSpinner />}
            {isRotatePending ? "Rotating…" : "Rotate freelancer"}
          </button>
        </div>
      )}

      {inputError && (
        <p id={`${inputId}-error`} role="alert" className="text-xs text-danger-soft">
          {inputError}
        </p>
      )}

      {rotateState && rotateState.phase !== "idle" && (
        <TxStatusBanner state={rotateState} successMessage="Freelancer address rotated." />
      )}
    </section>
  );
}
