"use client";

import { useId, useState } from "react";
import { validateArbiterAddress } from "@/app/(app)/create/validation";
import type { ActionState } from "@/app/hooks/useActionStates";
import ButtonSpinner from "@/app/components/ButtonSpinner";
import TxStatusBanner from "@/app/components/TxStatusBanner";

export interface ReplaceArbiterPanelProps {
  /** Current arbiter address, shown for reference. */
  currentArbiter: string;
  /** True when the viewer is the job's client (the only party shown this panel). */
  isClient: boolean;
  /** Calls `replace_arbiter(new_arbiter)`. */
  onReplace: (newArbiter: string) => void;
  /** Whether a replace transaction is in flight. */
  isReplacePending?: boolean;
  /** Transaction state for the replace call; shown once it leaves `idle`. */
  replaceState?: ActionState | null;
}

const btn =
  "inline-flex items-center justify-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-all " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page " +
  "disabled:opacity-40 disabled:cursor-not-allowed";

/**
 * Client-only "Replace arbiter" panel (#1061). Calls the contract's
 * `replace_arbiter` through the usual build-tx/submit flow; the backend does
 * not allow this method yet (#1154), so the error state here is expected
 * until that lands.
 */
export default function ReplaceArbiterPanel({
  currentArbiter,
  isClient,
  onReplace,
  isReplacePending = false,
  replaceState = null,
}: ReplaceArbiterPanelProps) {
  const inputId = useId();
  const [newArbiter, setNewArbiter] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  if (!isClient) return null;

  function handleStart() {
    const trimmed = newArbiter.trim();
    const error = trimmed
      ? validateArbiterAddress(trimmed) || null
      : "This field is required.";
    setInputError(error);
    if (error) return;
    setConfirming(true);
  }

  function handleConfirm() {
    const trimmed = newArbiter.trim();
    setConfirming(false);
    onReplace(trimmed);
  }

  return (
    <section
      data-testid="replace-arbiter-panel"
      aria-label="Replace arbiter"
      className="rounded-xl border border-border-subtle bg-surface-field p-4 sm:p-5 space-y-2"
    >
      <h3 className="text-sm font-semibold text-text-secondary">Replace arbiter</h3>
      <p className="text-xs text-text-muted">
        Current arbiter:{" "}
        <span className="font-mono text-text-primary" data-testid="replace-arbiter-current">
          {currentArbiter}
        </span>
      </p>

      {confirming ? (
        <div
          data-testid="replace-arbiter-confirm"
          role="group"
          aria-label="Confirm arbiter replacement"
          className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-card p-3 text-xs"
        >
          <p className="text-text-secondary">
            Replace the arbiter with{" "}
            <span className="font-mono text-text-primary">{newArbiter.trim()}</span>? This cannot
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
              data-testid="replace-arbiter-confirm-button"
              onClick={handleConfirm}
              className={`${btn} bg-success text-surface-page hover:bg-success/80 focus-visible:ring-success-soft`}
            >
              Confirm replacement
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <label htmlFor={inputId} className="sr-only">
            New arbiter address
          </label>
          <input
            id={inputId}
            type="text"
            data-testid="replace-arbiter-input"
            value={newArbiter}
            onChange={(e) => {
              setNewArbiter(e.target.value);
              setInputError(null);
            }}
            placeholder="New arbiter address (G… or C…)"
            spellCheck={false}
            disabled={isReplacePending}
            aria-invalid={!!inputError}
            aria-describedby={inputError ? `${inputId}-error` : undefined}
            className="min-w-0 flex-1 font-mono text-xs px-3 py-1.5 rounded-lg bg-surface-field border border-border-subtle text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft"
          />
          <button
            type="button"
            data-testid="replace-arbiter-start"
            onClick={handleStart}
            disabled={isReplacePending}
            className={`${btn} bg-accent-soft text-text-primary hover:bg-accent-soft/80 focus-visible:ring-accent-soft`}
          >
            {isReplacePending && <ButtonSpinner />}
            {isReplacePending ? "Replacing…" : "Replace arbiter"}
          </button>
        </div>
      )}

      {inputError && (
        <p id={`${inputId}-error`} role="alert" className="text-xs text-danger-soft">
          {inputError}
        </p>
      )}

      {replaceState && replaceState.phase !== "idle" && (
        <TxStatusBanner state={replaceState} successMessage="Arbiter replaced." />
      )}
    </section>
  );
}
