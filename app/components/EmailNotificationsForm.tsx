"use client";

import { useId, useState } from "react";
import { BACKEND_URL } from "@/app/lib/config";

/** Notification types the backend accepts for per-contract email alerts (#1123). */
export const EMAIL_NOTIFICATION_EVENT_TYPES = [
  "delivered",
  "approved",
  "disputed",
  "auto_release_available",
] as const;

export type EmailNotificationEventType = (typeof EMAIL_NOTIFICATION_EVENT_TYPES)[number];

const EVENT_LABELS: Record<EmailNotificationEventType, string> = {
  delivered: "Milestone delivered",
  approved: "Milestone approved",
  disputed: "Milestone disputed",
  auto_release_available: "Auto-release window opening",
};

const SUCCESS_MESSAGE = "Confirmation email sent — check your email to confirm your subscription.";
const RATE_LIMITED_MESSAGE =
  "You've sent too many subscription requests. Please wait a while and try again.";
const DISABLED_MESSAGE = "Email notifications aren't available right now. Please try again later.";
const GENERIC_ERROR_MESSAGE = "Could not subscribe. Please try again.";

/** Deliberately kept off zod: see the CSP note in #1123's repo history about eval probing. */
export function isValidEmailAddress(value: string): boolean {
  const email = value.trim();
  return email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

interface EmailNotificationsFormProps {
  contractId: string;
}

/**
 * "Email me about this job" double opt-in form (#1123). The address lives in
 * component state only — it is never written to browser storage — and is
 * cleared once the backend accepts the subscription.
 */
export default function EmailNotificationsForm({ contractId }: EmailNotificationsFormProps) {
  const idPrefix = useId();
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<EmailNotificationEventType[]>([
    ...EMAIL_NOTIFICATION_EVENT_TYPES,
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const toggle = (eventType: EmailNotificationEventType) => {
    setSelected((current) =>
      current.includes(eventType) ? current.filter((t) => t !== eventType) : [...current, eventType]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim();
    if (!isValidEmailAddress(trimmedEmail)) {
      setStatus({ kind: "error", message: "Enter a valid email address." });
      return;
    }
    if (selected.length === 0) {
      setStatus({ kind: "error", message: "Select at least one notification type." });
      return;
    }

    setSubmitting(true);
    setStatus(null);
    try {
      const res = await fetch(`${BACKEND_URL}/api/notifications/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contract_id: contractId,
          email: trimmedEmail,
          // Always send the chosen subset explicitly, in the documented order.
          event_types: EMAIL_NOTIFICATION_EVENT_TYPES.filter((t) => selected.includes(t)),
        }),
      });

      if (res.ok) {
        setStatus({ kind: "success", message: SUCCESS_MESSAGE });
        setEmail("");
      } else if (res.status === 429) {
        setStatus({ kind: "error", message: RATE_LIMITED_MESSAGE });
      } else if (res.status === 503) {
        setStatus({ kind: "error", message: DISABLED_MESSAGE });
      } else {
        setStatus({ kind: "error", message: GENERIC_ERROR_MESSAGE });
      }
    } catch {
      setStatus({ kind: "error", message: GENERIC_ERROR_MESSAGE });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => void handleSubmit(e)}
      className="rounded-lg border border-border-subtle bg-surface-field px-3 py-3 space-y-3"
      aria-label="Email notifications for this job"
      data-testid="email-notifications-form"
    >
      <p className="text-xs font-semibold text-text-secondary">Email me about this job</p>
      <label htmlFor={`${idPrefix}-email`} className="block text-xs text-text-muted">
        Email address
        <input
          id={`${idPrefix}-email`}
          type="email"
          autoComplete="email"
          value={email}
          disabled={submitting}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="mt-1 block w-full rounded border border-border-subtle bg-surface-card px-2 py-1 text-sm text-text-primary disabled:opacity-50"
        />
      </label>
      <fieldset>
        <legend className="text-xs text-text-muted">Notify me when</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {EMAIL_NOTIFICATION_EVENT_TYPES.map((eventType) => (
            <label
              key={eventType}
              htmlFor={`${idPrefix}-${eventType}`}
              className="inline-flex items-center gap-1.5 text-xs text-text-secondary"
            >
              <input
                id={`${idPrefix}-${eventType}`}
                type="checkbox"
                checked={selected.includes(eventType)}
                disabled={submitting}
                onChange={() => toggle(eventType)}
              />
              {EVENT_LABELS[eventType]}
            </label>
          ))}
        </div>
      </fieldset>
      <button
        type="submit"
        disabled={submitting}
        className="px-3 py-1.5 rounded bg-accent hover:bg-accent-hover text-text-primary text-xs font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {submitting ? "Sending…" : "Subscribe"}
      </button>
      {status && (
        <p
          role="status"
          aria-live="polite"
          data-testid="email-notifications-status"
          className={`text-xs ${status.kind === "success" ? "text-green-400" : "text-red-400"}`}
        >
          {status.message}
        </p>
      )}
    </form>
  );
}
