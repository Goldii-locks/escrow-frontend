"use client";

import { useCallback } from "react";
import { useToast } from "@/app/context/ToastContext";

export const disputeReasonBackupFilename = "dispute-reason-backup.txt";

export function buildDisputeReasonBackupText(
  disputeReason: string,
  hash: string,
): string {
  return [
    "Dispute Reason Backup",
    "====================",
    "",
    "Reason:",
    disputeReason,
    "",
    "Hash:",
    hash,
    "",
  ].join("\n");
}

export interface DisputeReasonBackupPanelProps {
  disputeReason: string;
  hash: string;
  onDismiss: () => void;
}

export default function DisputeReasonBackupPanel({
  disputeReason,
  hash,
  onDismiss,
}: DisputeReasonBackupPanelProps) {
  const { showToast } = useToast();
  const backupText = buildDisputeReasonBackupText(disputeReason, hash);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(backupText);
      showToast("Dispute reason copied to clipboard.", "success");
    } catch {
      showToast("Failed to copy dispute reason to clipboard.", "error");
    }
  }, [backupText, showToast]);

  const handleDownload = useCallback(() => {
    const blob = new Blob([backupText], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = disputeReasonBackupFilename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, [backupText]);

  return (
    <div
      data-testid="dispute-reason-backup-panel"
      className="rounded-xl border border-border-subtle bg-surface-card p-6 space-y-4"
    >
      <h3 className="text-base font-semibold text-text-primary">
        Dispute Reason Backup
      </h3>

      <div className="space-y-2">
        <label className="text-xs font-medium text-text-secondary uppercase">
          Reason
        </label>
        <p
          data-testid="dispute-reason-backup-text"
          className="whitespace-pre-wrap break-all text-sm text-text-primary bg-surface-field border border-border-subtle rounded p-3"
        >
          {backupText}
        </p>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-text-secondary uppercase">
          Hash
        </label>
        <p
          data-testid="dispute-reason-backup-hash"
          className="text-xs font-mono text-text-primary truncate"
          title={hash}
        >
          {hash}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <button
          type="button"
          onClick={handleCopy}
          data-testid="dispute-reason-backup-copy"
          className="flex-1 items-center justify-center gap-2 border border-border-subtle bg-surface-field px-4 py-2 text-sm text-text-primary hover:border-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
        >
          Copy
        </button>
        <button
          type="button"
          onClick={handleDownload}
          data-testid="dispute-reason-backup-download"
          className="flex-1 items-center justify-center gap-2 border border-border-subtle bg-surface-field px-4 py-2 text-sm text-text-primary hover:border-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
        >
          Download
        </button>
        <button
          type="button"
          onClick={onDismiss}
          data-testid="dispute-reason-backup-done"
          className="flex-1 items-center justify-center border border-border-subtle bg-surface-field px-4 py-2 text-sm text-text-primary hover:border-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
        >
          Done
        </button>
      </div>
    </div>
  );
}
