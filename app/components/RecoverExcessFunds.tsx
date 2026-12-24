"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ActionState } from "@/app/hooks/useActionStates";
import ButtonSpinner from "@/app/components/ButtonSpinner";
import TxStatusBanner from "@/app/components/TxStatusBanner";
import { formatBaseUnits } from "@/app/lib/amounts";
import {
  NOTHING_TO_SWEEP_MESSAGE,
  previewSweepExcess,
  validateSweepTokenInput,
  type SweepPreview,
} from "@/app/lib/sweep_excess";
import { validateTokenContract } from "@/app/lib/token_validation";

export interface RecoverExcessFundsProps {
  /** The escrow contract (the job id). */
  contractId: string;
  /** The connected client's address; the caller and the recipient. */
  clientAddress: string;
  /** The job's settlement token, checked automatically. */
  jobToken?: string | null;
  jobTokenSymbol?: string;
  jobTokenDecimals?: number;
  /** Submits `sweep_excess(client, token)`; resolves to the tx hash or null. */
  onSweep: (token: string) => Promise<string | null>;
  /** Transaction state for a sweep of `token`. */
  getSweepState: (token: string) => ActionState;
  /** Whether a sweep of `token` is in flight. */
  isSweepPending: (token: string) => boolean;
}

interface TokenTarget {
  address: string;
  symbol: string;
  decimals: number;
}

type CheckState = { status: "idle" } | { status: "checking" } | SweepPreview;

const btn =
  "inline-flex items-center justify-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-all " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page " +
  "disabled:opacity-40 disabled:cursor-not-allowed";

/**
 * Client-only "Recover excess funds" panel (#898). Checks what
 * `sweep_excess` would pay for the job's token and offers the action only
 * when the surplus is positive; a second form checks any other token.
 * The amount is confirmed before anything is signed.
 */
export default function RecoverExcessFunds({
  contractId,
  clientAddress,
  jobToken,
  jobTokenSymbol = "XLM",
  jobTokenDecimals = 7,
  onSweep,
  getSweepState,
  isSweepPending,
}: RecoverExcessFundsProps) {
  const inputId = useId();
  const [jobCheck, setJobCheck] = useState<CheckState>({ status: "idle" });
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherInput, setOtherInput] = useState("");
  const [otherInputError, setOtherInputError] = useState<string | null>(null);
  const [otherTarget, setOtherTarget] = useState<TokenTarget | null>(null);
  const [otherCheck, setOtherCheck] = useState<CheckState>({ status: "idle" });
  /** The token whose sweep is waiting for confirmation. */
  const [confirming, setConfirming] = useState<"job" | "other" | null>(null);

  /**
   * Tracks the most-recently-typed value in the "other token" input so
   * handleCheckOther can bail out if the input changed while it was awaiting.
   */
  const latestOtherInputRef = useRef("");
  /**
   * Monotonically-increasing counter; incremented on every new check AND on
   * every input edit.  handleCheckOther captures the value at the start and
   * discards any state write if a later id has been issued.
   */
  const checkIdRef = useRef(0);

  // ── Focus management (#1047) ──────────────────────────────────────────────
  //
  // confirmGroupRefs: refs to the confirmation <div role="group"> for each row.
  // recoverButtonRefs: refs to the "Recover excess funds" button for each row.
  //
  // On confirming null→kind: focus the confirm group so screen readers announce
  // its label and keyboard users land inside it without accidentally activating
  // the Confirm button.
  //
  // On confirming kind→null: focus the recover button of that row, but only if
  // it is still in the document. It will be gone after a successful sweep (the
  // row disappears once the balance re-check shows nothing left); in that case
  // we leave focus wherever the browser puts it.
  //
  // prevConfirmingRef lets useLayoutEffect detect the transition direction
  // without adding confirming to any dependency array twice.
  const confirmGroupRefs = useRef<Partial<Record<"job" | "other", HTMLDivElement>>>({});
  const recoverButtonRefs = useRef<Partial<Record<"job" | "other", HTMLButtonElement>>>({});
  const prevConfirmingRef = useRef<"job" | "other" | null>(null);
  const isInitialMountRef = useRef(true);

  useLayoutEffect(() => {
    // Skip the very first render — we never steal focus on mount.
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      prevConfirmingRef.current = confirming;
      return;
    }

    const prev = prevConfirmingRef.current;
    prevConfirmingRef.current = confirming;

    if (confirming !== null && prev === null) {
      // null → kind: confirmation opened; move focus into the group.
      confirmGroupRefs.current[confirming]?.focus();
    } else if (confirming === null && prev !== null) {
      // kind → null: confirmation closed; return focus to the recover button
      // only if it is still mounted (it disappears on a successful sweep).
      const btn = recoverButtonRefs.current[prev];
      if (btn && document.contains(btn)) {
        btn.focus();
      }
    }
  }, [confirming]);

  const checkJobToken = useCallback(async () => {
    if (!jobToken) return;
    setJobCheck({ status: "checking" });
    setJobCheck(await previewSweepExcess(contractId, clientAddress, jobToken));
  }, [contractId, clientAddress, jobToken]);

  useEffect(() => {
    let active = true;
    if (!jobToken) return;
    void previewSweepExcess(contractId, clientAddress, jobToken).then((result) => {
      if (active) setJobCheck(result);
    });
    return () => {
      active = false;
    };
  }, [contractId, clientAddress, jobToken]);

  async function handleCheckOther() {
    const error = validateSweepTokenInput(otherInput);
    setOtherInputError(error);
    if (error) return;

    const address = otherInput.trim();
    // Bump the counter so this request owns the current id.
    const checkId = ++checkIdRef.current;

    /** Returns true if this request is still the current one and the input
     *  still holds the address we were asked to check. */
    const isCurrent = () =>
      checkIdRef.current === checkId && latestOtherInputRef.current.trim() === address;

    setConfirming(null);
    setOtherCheck({ status: "checking" });
    try {
      const [preview, token] = await Promise.all([
        previewSweepExcess(contractId, clientAddress, address),
        validateTokenContract(address),
      ]);
      if (!isCurrent()) return;
      setOtherTarget({
        address,
        symbol: token.valid && token.symbol ? token.symbol : "units",
        // Unknown decimals → show raw base units rather than guess a scale.
        decimals: token.valid && typeof token.decimals === "number" ? token.decimals : 0,
      });
      setOtherCheck(preview);
    } catch {
      if (!isCurrent()) return;
      setOtherCheck({
        status: "error",
        message: "We couldn't check this token. Please try again.",
      });
    }
  }

  async function handleConfirm(kind: "job" | "other") {
    const token = kind === "job" ? jobToken : otherTarget?.address;
    if (!token) return;
    setConfirming(null);
    const txHash = await onSweep(token);
    if (txHash !== null) {
      if (kind === "job") await checkJobToken();
      else setOtherCheck(await previewSweepExcess(contractId, clientAddress, token));
    }
  }

  const jobTarget: TokenTarget | null = jobToken
    ? { address: jobToken, symbol: jobTokenSymbol, decimals: jobTokenDecimals }
    : null;
  const jobState = jobToken ? getSweepState(jobToken) : null;
  const otherState = otherTarget ? getSweepState(otherTarget.address) : null;
  const showJobPanel =
    jobTarget !== null &&
    (jobCheck.status === "available" || (jobState && jobState.phase !== "idle"));

  function renderSweepRow(kind: "job" | "other", target: TokenTarget, check: CheckState) {
    const pending = isSweepPending(target.address);
    if (check.status !== "available") return null;
    const amountText = `${formatBaseUnits(check.amount.toString(), { decimals: target.decimals })} ${target.symbol}`;

    if (confirming === kind) {
      return (
        <div
          // tabIndex={-1} lets us programmatically focus the group so the
          // screen reader announces its aria-label ("Confirm recovery") when
          // the confirmation opens. outline-none suppresses the browser's
          // default focus ring on a non-interactive container; interactive
          // children inside keep their own focus-visible rings.
          tabIndex={-1}
          ref={(el) => {
            if (el) confirmGroupRefs.current[kind] = el;
          }}
          data-testid={`sweep-confirm-${kind}`}
          role="group"
          aria-label="Confirm recovery"
          className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-field p-3 text-xs outline-none"
        >
          <p className="text-text-secondary">
            Recover <span className="font-mono text-text-primary">{amountText}</span> to your
            wallet? Only tokens the escrow doesn&apos;t owe anyone are sent.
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
              data-testid={`sweep-confirm-${kind}-button`}
              onClick={() => void handleConfirm(kind)}
              className={`${btn} bg-success text-surface-page hover:bg-success/80 focus-visible:ring-success-soft`}
            >
              Confirm recovery
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-text-secondary">
          Recoverable:{" "}
          <span data-testid={`sweep-amount-${kind}`} className="font-mono text-text-primary">
            {amountText}
          </span>
        </p>
        <button
          type="button"
          ref={(el) => {
            if (el) recoverButtonRefs.current[kind] = el;
          }}
          data-testid={`sweep-button-${kind}`}
          onClick={() => setConfirming(kind)}
          disabled={pending}
          className={`${btn} bg-accent-soft text-text-primary hover:bg-accent-soft/80 focus-visible:ring-accent-soft`}
        >
          {pending && <ButtonSpinner />}
          {pending ? "Recovering…" : "Recover excess funds"}
        </button>
      </div>
    );
  }

  return (
    <section
      data-testid="recover-excess-funds"
      aria-label="Recover excess funds"
      className="space-y-2"
    >
      {jobCheck.status === "error" && (
        <div className="rounded-lg border border-border-subtle bg-surface-card p-3 space-y-2">
          <p className="text-sm font-semibold text-text-primary">Recover excess funds</p>
          <p
            role="alert"
            data-testid="recover-excess-job-error"
            className="text-xs text-danger-soft"
          >
            {jobCheck.message}
          </p>
          <button
            type="button"
            data-testid="recover-excess-job-retry"
            onClick={() => void checkJobToken()}
            className={`${btn} border border-border-subtle bg-surface-field text-text-primary focus-visible:ring-accent-soft`}
          >
            Retry
          </button>
        </div>
      )}

      {showJobPanel && jobTarget && (
        <div className="rounded-lg border border-border-subtle bg-surface-card p-3 space-y-2">
          <p className="text-sm font-semibold text-text-primary">Recover excess funds</p>
          <p className="text-xs text-text-muted">
            This escrow holds more {jobTarget.symbol} than it owes (for example an extra deposit).
            You can send the surplus back to your wallet.
          </p>
          {renderSweepRow("job", jobTarget, jobCheck)}
          {jobState && jobState.phase !== "idle" && (
            <TxStatusBanner state={jobState} successMessage="Excess funds recovered." />
          )}
        </div>
      )}

      <div className="text-xs">
        <button
          type="button"
          data-testid="sweep-other-toggle"
          onClick={() => setOtherOpen((open) => !open)}
          aria-expanded={otherOpen}
          className="text-text-muted underline-offset-2 hover:underline hover:text-text-secondary"
        >
          {otherOpen ? "Hide token recovery" : "Sent a different token to this escrow by mistake?"}
        </button>
      </div>

      {otherOpen && (
        <div
          data-testid="sweep-other-panel"
          className="rounded-lg border border-border-subtle bg-surface-card p-3 space-y-2"
        >
          <label htmlFor={inputId} className="block text-xs text-text-muted">
            Token contract address
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={inputId}
              type="text"
              data-testid="sweep-other-input"
              value={otherInput}
              onChange={(e) => {
                setOtherInput(e.target.value);
                latestOtherInputRef.current = e.target.value;
                checkIdRef.current++;
                setOtherInputError(null);
                setOtherCheck({ status: "idle" });
                setConfirming(null);
              }}
              placeholder="C…"
              spellCheck={false}
              aria-invalid={!!otherInputError}
              aria-describedby={otherInputError ? `${inputId}-error` : undefined}
              className="min-w-0 flex-1 font-mono text-xs px-3 py-1.5 rounded-lg bg-surface-field border border-border-subtle text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent-soft"
            />
            <button
              type="button"
              data-testid="sweep-other-check"
              onClick={() => void handleCheckOther()}
              disabled={otherCheck.status === "checking"}
              className={`${btn} border border-border-subtle bg-surface-field text-text-primary focus-visible:ring-accent-soft`}
            >
              {otherCheck.status === "checking" && <ButtonSpinner />}
              Check balance
            </button>
          </div>
          {otherInputError && (
            <p id={`${inputId}-error`} role="alert" className="text-xs text-danger-soft">
              {otherInputError}
            </p>
          )}
          {otherCheck.status === "nothing" && (
            <p role="status" data-testid="sweep-other-nothing" className="text-xs text-text-muted">
              {NOTHING_TO_SWEEP_MESSAGE}
            </p>
          )}
          {otherCheck.status === "error" && (
            <p role="alert" className="text-xs text-danger-soft">
              {otherCheck.message}
            </p>
          )}
          {otherTarget && renderSweepRow("other", otherTarget, otherCheck)}
          {otherState && otherState.phase !== "idle" && (
            <TxStatusBanner state={otherState} successMessage="Tokens recovered." />
          )}
        </div>
      )}
    </section>
  );
}
