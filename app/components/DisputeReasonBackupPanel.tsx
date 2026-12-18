"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/app/context/ToastContext";
import {
  buildDisputeReasonBackupText,
  disputeReasonBackupFilename,
} from "@/app/lib/dispute_reason";

export interface DisputeReasonBackupPanelProps {
  /** The dispute reason text as submitted (pre-hash, pre-trim). */
  reason: string;
  /** Hex-encoded SHA-256 hash sent on-chain as `reason_hash`. */
  hash: string;
  onDismiss: () => void;
  /**
   * When true, Escape is ignored (e.g. while a copy or download is in
   * flight). Defaults to false.
   */
  isSaving?: boolean;
}

/** Focusable elements we consider part of the tab order. */
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * #804: shown once, right after a dispute is successfully raised. The
 * contract only stores the hash, so this is the only place the user will
 * ever see their own reason text paired with the hash that was committed
 * on-chain — closing this panel without saving it loses the text for good.
 */
export default function DisputeReasonBackupPanel({
  reason,
  hash,
  onDismiss,
  isSaving = false,
}: DisputeReasonBackupPanelProps) {
  const { showToast } = useToast();
  const text = buildDisputeReasonBackupText(reason, hash);

  const dialogRef = useRef<HTMLDivElement>(null);
  // Capture the element that had focus before we opened so we can restore it.
  const returnFocusRef = useRef<Element | null>(null);

  // On mount: capture opener focus, then move focus into the dialog.
  useEffect(() => {
    returnFocusRef.current = document.activeElement;

    const dialog = dialogRef.current;
    if (!dialog) return;

    const firstFocusable = dialog.querySelector<HTMLElement>(FOCUSABLE);
    if (firstFocusable) {
      firstFocusable.focus();
    } else {
      dialog.focus();
    }

    // On unmount (close): restore focus to the opener if it's still present.
    return () => {
      const el = returnFocusRef.current;
      if (el && document.contains(el) && typeof (el as HTMLElement).focus === "function") {
        (el as HTMLElement).focus();
      }
    };
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      if (!isSaving) {
        onDismiss();
      }
      return;
    }

    if (event.key === "Tab") {
      const dialog = dialogRef.current;
      if (!dialog) return;

      // Recompute every keypress so disabled elements are excluded correctly.
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        // Shift+Tab: if focus is on the first (or the container), wrap to last.
        if (active === first || active === dialog) {
          event.preventDefault();
          last.focus();
        }
      } else {
        // Tab: if focus is on the last (or the container), wrap to first.
        if (active === last || active === dialog) {
          event.preventDefault();
          first.focus();
        }
      }
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Dispute reason and hash copied to clipboard", "success");
    } catch {
      showToast("Could not copy the dispute reason", "error");
    }
  };

  const handleDownload = () => {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = disputeReasonBackupFilename(hash);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      ref={dialogRef}
      data-testid="dispute-reason-backup-panel"
      role="dialog"
      aria-modal="true"
      aria-label="Save your dispute reason"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-lg rounded-lg border border-white/10 bg-surface p-6">
        <h2 className="mb-2 text-lg font-semibold text-primary">Save your dispute reason</h2>
        <p className="mb-4 text-sm text-secondary">
          The contract only stores a hash of your reason, not the text. Nobody — including you after
          a reload — will be able to see the original text unless you save it now.
        </p>

        <pre
          data-testid="dispute-reason-backup-text"
          className="mb-4 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border border-white/10 bg-black/20 p-3 text-xs text-secondary"
        >
          {text}
        </pre>

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={handleDownload}
            data-testid="dispute-reason-backup-download"
            className="rounded-md border border-white/10 px-4 py-2 text-sm text-primary hover:bg-white/5"
          >
            Download .txt
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            data-testid="dispute-reason-backup-copy"
            className="rounded-md border border-white/10 px-4 py-2 text-sm text-primary hover:bg-white/5"
          >
            Copy
          </button>
          <button
            type="button"
            onClick={onDismiss}
            data-testid="dispute-reason-backup-dismiss"
            className="rounded-md bg-accent px-4 py-2 text-sm text-white hover:opacity-90"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
