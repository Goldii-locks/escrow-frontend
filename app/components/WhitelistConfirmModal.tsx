"use client";

import { useEffect, useRef, useState } from "react";
import { getConfirmCopy, type WhitelistAction } from "@/app/lib/admin_whitelist_panel";
import { CONTRACT_ID, NETWORK_PASSPHRASE } from "@/app/lib/config";
import { networkLabel, truncateContractId } from "@/app/lib/network";

export interface WhitelistConfirmModalProps {
  /** Action awaiting confirmation; `null` keeps the modal closed. */
  action: WhitelistAction | null;
  onCancel: () => void;
  onConfirm: (action: WhitelistAction) => void;
  /** Contract the transaction targets; defaults to the configured one. */
  contractId?: string;
  /** Network the transaction targets; defaults to the configured one. */
  networkPassphrase?: string;
  /** Whether a transaction is currently in flight (disables Escape). */
  isInFlight?: boolean;
}

/**
 * Double-confirm dialog shown before the admin signs a whitelist transaction.
 * The form submit only opens this dialog (first confirmation); the confirm
 * button stays disabled until the acknowledgement is ticked (second).
 */
export default function WhitelistConfirmModal({
  action,
  onCancel,
  onConfirm,
  contractId = CONTRACT_ID,
  networkPassphrase = NETWORK_PASSPHRASE,
  isInFlight = false,
}: WhitelistConfirmModalProps) {
  if (!action) return null;
  // Keyed so the acknowledgement resets for every new action.
  return (
    <ConfirmBody
      key={`${action.kind}-${action.token}`}
      action={action}
      onCancel={onCancel}
      onConfirm={onConfirm}
      contractId={contractId}
      networkPassphrase={networkPassphrase}
      isInFlight={isInFlight}
    />
  );
}

function ConfirmBody({
  action,
  onCancel,
  onConfirm,
  contractId,
  networkPassphrase,
  isInFlight,
}: Required<WhitelistConfirmModalProps> & { action: WhitelistAction }) {
  const [acknowledged, setAcknowledged] = useState(false);
  const copy = getConfirmCopy(action);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<Element | null>(null);

  // Remember the element that opened the dialog so focus returns on close.
  useEffect(() => {
    triggerRef.current = document.activeElement;
    return () => {
      if (triggerRef.current instanceof HTMLElement) {
        triggerRef.current.focus();
      }
    };
  }, []);

  // Move focus into the dialog on open.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const first = dialog.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    first?.focus();
  }, []);

  // Escape key closes the dialog unless a transaction is in flight.
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isInFlight) {
        onCancel();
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
  }, [isInFlight, onCancel]);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="whitelist-confirm-title"
      data-testid="whitelist-confirm-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full sm:max-w-lg rounded-xl border border-gray-700 bg-gray-900 p-6 space-y-4">
        <h2 id="whitelist-confirm-title" className="text-lg font-semibold">
          {copy.title}
        </h2>
        <p className="text-sm text-gray-400">{copy.description}</p>
        <p
          data-testid="whitelist-confirm-token"
          className="font-mono text-sm break-all bg-gray-800 rounded-lg px-4 py-3"
        >
          {action.token}
        </p>
        <p data-testid="whitelist-confirm-target" className="text-xs text-gray-400">
          Network: <span className="font-semibold">{networkLabel(networkPassphrase)}</span>
          {" · "}Contract:{" "}
          <span className="font-mono" title={contractId}>
            {truncateContractId(contractId) || "Not configured"}
          </span>
        </p>
        <label className="flex items-start gap-2 text-sm text-gray-300">
          <input
            type="checkbox"
            className="mt-1"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
          />
          <span>{copy.acknowledgement}</span>
        </label>
        <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(action)}
            disabled={!acknowledged}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-medium transition"
          >
            {copy.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
