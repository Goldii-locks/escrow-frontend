"use client";

import { useState } from "react";
import type { ActionState } from "@/app/hooks/useActionStates";
import ButtonSpinner from "@/app/components/ButtonSpinner";
import TxStatusBanner from "@/app/components/TxStatusBanner";
import { type Milestone } from "@/app/lib/api_schemas";

export interface ExtendMilestoneDeadlinePanelProps {
  milestones: Milestone[];
  /** True when the viewer is this job's client; only the client can request an extension. */
  isClient: boolean;
  /** Calls `extend_milestone_deadline(client, milestoneIndex, extraSeconds)`. */
  onExtend: (milestoneIndex: number, extraSeconds: number) => Promise<string | null>;
  getExtendState: (milestoneIndex: number) => ActionState;
  isExtendPending: (milestoneIndex: number) => boolean;
}

const btn =
  "inline-flex items-center justify-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-all " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page " +
  "disabled:opacity-40 disabled:cursor-not-allowed";

/** Preset extension lengths offered in the UI. */
const EXTENSION_OPTIONS = [
  { label: "+1 day", seconds: 86400 },
  { label: "+3 days", seconds: 259200 },
  { label: "+7 days", seconds: 604800 },
];

/**
 * A milestone can still have its auto-release deadline extended while it is
 * active and not yet resolved. `Disputed` and fully `PartiallyReleased` /
 * released milestones are excluded — there is nothing left for an extension
 * to apply to, and `Disputed` milestones are the arbiter's to resolve (#1060).
 */
function isExtendable(milestone: Milestone): boolean {
  return milestone.status === "Pending" || milestone.status === "Delivered";
}

/**
 * Lets the client extend a milestone's auto-release deadline (#1060).
 */
export default function ExtendMilestoneDeadlinePanel({
  milestones,
  isClient,
  onExtend,
  getExtendState,
  isExtendPending,
}: ExtendMilestoneDeadlinePanelProps) {
  const [confirming, setConfirming] = useState<{ index: number; seconds: number } | null>(null);

  if (!isClient) return null;

  const extendable = milestones.filter(isExtendable);
  if (extendable.length === 0) return null;

  async function handleConfirm() {
    if (!confirming) return;
    const { index, seconds } = confirming;
    setConfirming(null);
    await onExtend(index, seconds);
  }

  return (
    <section
      data-testid="extend-milestone-deadline-panel"
      aria-label="Extend milestone deadline"
      className="rounded-xl border border-border-subtle bg-surface-field p-4 sm:p-5 space-y-3"
    >
      <h3 className="text-sm font-semibold text-text-secondary">Extend milestone deadline</h3>
      <p className="text-xs text-text-muted">
        Give the freelancer more time before this milestone auto-releases.
      </p>

      {extendable.map((m) => {
        const pending = isExtendPending(m.index);
        const state = getExtendState(m.index);
        const isConfirmingThis = confirming?.index === m.index;

        return (
          <div
            key={m.index}
            className="rounded-lg border border-border-subtle bg-surface-card p-2 sm:p-3 space-y-2"
            data-testid={`extend-deadline-${m.index}`}
          >
            <p className="text-xs font-semibold text-text-primary">Milestone {m.index + 1}</p>

            {isConfirmingThis ? (
              <div
                data-testid={`extend-deadline-confirm-${m.index}`}
                role="group"
                aria-label="Confirm deadline extension"
                className="flex flex-col gap-2 text-xs"
              >
                <p className="text-text-secondary">
                  Extend this milestone&apos;s deadline by{" "}
                  {EXTENSION_OPTIONS.find((o) => o.seconds === confirming.seconds)?.label}?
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
                    data-testid={`extend-deadline-confirm-${m.index}-button`}
                    onClick={() => void handleConfirm()}
                    className={`${btn} bg-accent text-text-primary hover:bg-accent/90 focus-visible:ring-accent-soft`}
                  >
                    Confirm
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {EXTENSION_OPTIONS.map((option) => (
                  <button
                    key={option.seconds}
                    type="button"
                    data-testid={`extend-deadline-${m.index}-${option.seconds}`}
                    onClick={() => setConfirming({ index: m.index, seconds: option.seconds })}
                    disabled={pending}
                    className={`${btn} border border-border-subtle bg-surface-card text-text-primary hover:bg-surface-raised focus-visible:ring-accent-soft`}
                  >
                    {pending && <ButtonSpinner />}
                    {option.label}
                  </button>
                ))}
              </div>
            )}

            {state.phase !== "idle" && (
              <TxStatusBanner state={state} successMessage="Deadline extended." />
            )}
          </div>
        );
      })}
    </section>
  );
}
