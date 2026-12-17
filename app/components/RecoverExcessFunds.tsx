"use client";

/**
 * RecoverExcessFunds — panel that lets a client sweep excess token balances
 * back from an escrow contract.
 *
 * Issue #1046: when the job-token simulation errors, the panel now shows the
 * error message with a retry control instead of rendering nothing.
 */

import { useCallback, useEffect, useState } from "react";
import ButtonSpinner from "./ButtonSpinner";
import { previewSweepExcess, type SweepCheckResult } from "@/app/lib/sweep_excess";

export interface RecoverExcessFundsProps {
  /** Escrow contract address. */
  contractId: string;
  /** The job's own token address. */
  jobTokenAddress: string;
  /** Address that will receive the swept funds. */
  recipientAddress: string;
  /** Called when the user confirms a sweep for the job token. */
  onSweepJobToken?: () => void;
  /** Whether the sweep transaction is in flight. */
  isSweeping?: boolean;
  className?: string;
}

function initialCheck(): SweepCheckResult {
  return { status: "idle" };
}

export default function RecoverExcessFunds({
  contractId,
  jobTokenAddress,
  recipientAddress,
  onSweepJobToken,
  isSweeping = false,
  className = "",
}: RecoverExcessFundsProps) {
  const [jobCheck, setJobCheck] = useState<SweepCheckResult>(initialCheck);
  const [otherTokenAddress, setOtherTokenAddress] = useState("");
  const [otherCheck, setOtherCheck] = useState<SweepCheckResult>(initialCheck);
  const [checkingOther, setCheckingOther] = useState(false);

  const runJobCheck = useCallback(async () => {
    setJobCheck({ status: "loading" });
    const result = await previewSweepExcess(contractId, jobTokenAddress, recipientAddress);
    setJobCheck(result);
  }, [contractId, jobTokenAddress, recipientAddress]);

  useEffect(() => {
    void runJobCheck();
  }, [runJobCheck]);

  async function handleOtherCheck() {
    if (!otherTokenAddress.trim()) return;
    setCheckingOther(true);
    setOtherCheck({ status: "loading" });
    const result = await previewSweepExcess(contractId, otherTokenAddress.trim(), recipientAddress);
    setOtherCheck(result);
    setCheckingOther(false);
  }

  const showJobPanel =
    jobCheck.status === "available" || jobCheck.status === "error" || isSweeping;

  return (
    <section
      data-testid="recover-excess-funds"
      className={`space-y-4 ${className}`}
      aria-label="Recover excess funds"
    >
      <h3 className="text-base font-semibold text-text-primary">Recover Excess Funds</h3>

      {/* Job-token panel */}
      {showJobPanel && (
        <div
          data-testid="recover-excess-job-panel"
          className="rounded-lg border border-border-subtle bg-surface-card p-4 space-y-3"
        >
          {/* #1046: surface error with retry */}
          {jobCheck.status === "error" && (
            <div
              data-testid="recover-excess-job-error"
              role="alert"
              className="text-sm text-danger-soft"
            >
              <span>{jobCheck.message ?? "Could not check job token balance."}</span>
              <button
                type="button"
                data-testid="recover-excess-job-retry"
                onClick={() => void runJobCheck()}
                className="ml-2 underline hover:no-underline focus:outline-none"
              >
                Retry
              </button>
            </div>
          )}

          {jobCheck.status === "available" && (
            <>
              <p className="text-sm text-text-secondary">
                Excess job-token balance:{" "}
                <span
                  data-testid="recover-excess-job-amount"
                  className="font-mono text-text-primary"
                >
                  {jobCheck.amount}
                </span>
              </p>
              <button
                type="button"
                data-testid="recover-excess-job-sweep-btn"
                onClick={onSweepJobToken}
                disabled={isSweeping}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-accent text-text-primary text-sm font-medium hover:bg-accent/90 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSweeping && <ButtonSpinner className="h-4 w-4" />}
                {isSweeping ? "Sweeping…" : "Sweep to wallet"}
              </button>
            </>
          )}
        </div>
      )}

      {/* Loading indicator while the job check is in progress */}
      {jobCheck.status === "loading" && (
        <p
          data-testid="recover-excess-job-loading"
          className="text-sm text-text-secondary animate-pulse"
        >
          Checking job token balance…
        </p>
      )}

      {/* Other-token form */}
      <div
        data-testid="recover-excess-other-form"
        className="rounded-lg border border-border-subtle bg-surface-card p-4 space-y-3"
      >
        <p className="text-sm text-text-secondary">
          Check a different token for excess balance:
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            data-testid="recover-excess-other-input"
            value={otherTokenAddress}
            onChange={(e) => setOtherTokenAddress(e.target.value)}
            placeholder="Token contract address"
            className="flex-1 rounded-lg border border-border-subtle bg-surface-field px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          <button
            type="button"
            data-testid="recover-excess-other-check-btn"
            onClick={() => void handleOtherCheck()}
            disabled={checkingOther || !otherTokenAddress.trim()}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-border-subtle bg-surface-field text-text-primary text-sm font-medium hover:bg-surface-card/50 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {checkingOther ? "Checking…" : "Check"}
          </button>
        </div>
        {otherCheck.status === "error" && (
          <p
            data-testid="recover-excess-other-error"
            role="alert"
            className="text-sm text-danger-soft"
          >
            {otherCheck.message ?? "Could not check token balance."}
          </p>
        )}
        {otherCheck.status === "available" && (
          <p
            data-testid="recover-excess-other-amount"
            className="text-sm text-text-secondary"
          >
            Excess balance:{" "}
            <span className="font-mono text-text-primary">{otherCheck.amount}</span>
          </p>
        )}
        {otherCheck.status === "nothing" && (
          <p
            data-testid="recover-excess-other-nothing"
            className="text-sm text-text-muted"
          >
            No excess balance found for this token.
          </p>
        )}
      </div>
    </section>
  );
}
