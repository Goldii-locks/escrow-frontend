"use client";

/**
 * BatchApproveModal — confirmation dialog for batch-approving multiple
 * milestone releases in one transaction.
 *
 * Issue #1054: Escape closes the dialog (unless an action is in flight),
 * focus is moved into the dialog on open, Tab stays inside, and focus
 * returns to the opener on close.
 */

import { useEffect, useRef } from "react";
import ButtonSpinner from "./ButtonSpinner";

export interface BatchApproveModalProps {
  /** Whether the modal is visible. */
  isOpen: boolean;
  /** Called when the user dismisses the modal. */
  onClose: () => void;
  /** Called when the user confirms the batch approval. */
  onConfirm: () => void;
  /** Number of milestones being approved. */
  count: number;
  /** Whether the approval transaction is in flight. */
  isConfirming?: boolean;
}

export default function BatchApproveModal({
  isOpen,
  onClose,
  onConfirm,
  count,
  isConfirming = false,
}: BatchApproveModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<Element | null>(null);

  // Remember the element that opened the dialog so focus returns on close.
  useEffect(() => {
    if (isOpen) {
      triggerRef.current = document.activeElement;
    } else if (triggerRef.current instanceof HTMLElement) {
      triggerRef.current.focus();
    }
  }, [isOpen]);

  // Move focus into the dialog when it opens.
  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const first = dialog.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    first?.focus();
  }, [isOpen]);

  // Escape closes the dialog; Tab stays trapped inside.
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isConfirming) {
        onClose();
        return;
      }
      if (e.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusable = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isConfirming, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={dialogRef}
      data-testid="batch-approve-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm batch approval"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 sm:p-6"
    >
      <div
        data-testid="batch-approve-modal-panel"
        className="w-full sm:max-w-md rounded-xl border border-border-subtle bg-surface-card p-6 shadow-lg"
      >
        <h2
          data-testid="batch-approve-modal-title"
          className="text-lg font-semibold text-text-primary mb-2"
        >
          Confirm batch approval
        </h2>
        <p
          data-testid="batch-approve-modal-body"
          className="text-sm text-text-secondary mb-6"
        >
          You are about to approve and release{" "}
          <strong className="text-text-primary">{count}</strong>{" "}
          {count === 1 ? "milestone" : "milestones"}. This cannot be undone.
        </p>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <button
            type="button"
            data-testid="batch-approve-modal-cancel"
            onClick={onClose}
            disabled={isConfirming}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-border-subtle bg-surface-field text-text-primary text-sm font-medium hover:bg-surface-card/50 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="batch-approve-modal-confirm"
            onClick={onConfirm}
            disabled={isConfirming}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-accent text-text-primary text-sm font-medium hover:bg-accent/90 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isConfirming && <ButtonSpinner className="h-4 w-4" />}
            {isConfirming ? "Approving…" : "Approve all"}
          </button>
        </div>
      </div>
    </div>
  );
}
