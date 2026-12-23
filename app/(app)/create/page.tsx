"use client";

import { useCallback, useEffect, useState } from "react";
import Navbar from "@/app/components/Navbar";
import ButtonSpinner from "@/app/components/ButtonSpinner";
import TxStatusBanner from "@/app/components/TxStatusBanner";
import { getPhaseLabel } from "@/app/lib/transactions";
import { getSafeStorage } from "@/app/lib/safe_storage";
import Details from "./steps/Details";
import Milestones from "./steps/Milestones";
import Review from "./steps/Review";
import SuccessScreen from "./SuccessScreen";
import { buttonClassName, inputClassName } from "./ui";
import { useCreateJobForm } from "./useCreateJobForm";
import { usePrefillFromUrl } from "./usePrefillFromUrl";
import WizardTabs from "./WizardTabs";

/**
 * The create-job wizard. State, validation and submission live in
 * useCreateJobForm / validation.ts / submit.ts; this page only composes the
 * steps (#621).
 */
export default function CreateJob() {
  const form = useCreateJobForm();
  // Fill freelancer/token/amounts/days from the link, once, without submitting (#1121).
  const prefillNotices = usePrefillFromUrl(form);
  const { address, loading, phase, error, txHash, escrowContractId } = form;

  // ── Templates (Issue #1116) — persisted via safe_storage, keyed by address ──
  const [templates, setTemplates] = useState<{
    id: string;
    name: string;
    freelancer: string;
    arbiter: string;
    token: string;
    autoReleaseDays: string;
    milestones: { amount: string }[];
  }[]>([]);
  const [templateName, setTemplateName] = useState("");
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const storage = getSafeStorage();

  const templatesKey = address ? `create-job-templates:${address}` : null;

  useEffect(() => {
    if (!templatesKey) return;
    try {
      const raw = storage.getItem(templatesKey);
      if (raw) setTemplates(JSON.parse(raw));
    } catch {
      // Ignore corrupt stored templates.
    }
  }, [templatesKey, storage]);

  useEffect(() => {
    if (!templatesKey || address === null) return;
    try {
      storage.setItem(templatesKey, JSON.stringify(templates));
    } catch {
      // Storage unavailable; templates are best-effort.
    }
  }, [templatesKey, templates, storage, address]);

  const currentValues = {
    freelancer: form.details.freelancer,
    arbiter: form.details.arbiter,
    token: form.details.token,
    autoReleaseDays: form.details.autoReleaseDays,
    milestones: form.scope.milestones.map((m) => ({ amount: m.amount })),
  };

  const handleSaveTemplate = useCallback(() => {
    if (!address || !templateName.trim()) return;
    const next = {
      id: `tpl_${Date.now().toString(36)}`,
      name: templateName.trim(),
      ...currentValues,
    };
    setTemplates((prev) => [...prev, next]);
    setTemplateName("");
    setShowSaveDialog(false);
  }, [address, templateName, currentValues]);

  const handleApplyTemplate = useCallback(
    (tpl: typeof currentValues & { id: string; name: string }) => {
      if (!address) return;
      form.details.changeFreelancer(tpl.freelancer);
      form.details.changeArbiter(tpl.arbiter);
      form.details.changeToken(tpl.token);
      form.details.changeDeadline(tpl.autoReleaseDays);
      // Replace milestones with the template's milestones.
      while (form.scope.milestones.length > 0) {
        form.scope.removeMilestone(0);
      }
      tpl.milestones.forEach((m, i) => {
        if (i === 0) form.scope.updateMilestone(0, m.amount);
        else {
          form.scope.addMilestone();
          form.scope.updateMilestone(i, m.amount);
        }
      });
    },
    [address, form]
  );

  const handleDeleteTemplate = useCallback((id: string) => {
    setTemplates((prev) => prev.filter((t) => t.id !== id));
  }, []);

  if (txHash) return <SuccessScreen txHash={txHash} />;
  if (txHash) return <SuccessScreen txHash={txHash} escrowContractId={escrowContractId} />;

  return (
    <div
      className="min-h-screen bg-surface-page text-text-primary flex flex-col"
      data-testid="create-job-form-page"
    >
      <Navbar />

      <main className="flex-1 overflow-y-auto flex flex-col" id="main-content" tabIndex={-1}>
        <div className="max-w-xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-12 flex-1">
          <h1 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4 text-text-primary">
            Create New Job
          </h1>
          <p className="mb-6 text-sm leading-6 text-text-muted">
            Configure counterparties, funding structure, and delivery expectations before publishing
            the escrow job.
          </p>

          {prefillNotices.length > 0 && (
            <div
              className="mb-6 rounded-lg border border-border-subtle bg-surface-card px-4 py-3 text-sm text-text-secondary"
              role="status"
              data-testid="create-prefill-notices"
            >
              <ul className="list-disc pl-5 space-y-1">
                {prefillNotices.map((notice, index) => (
                  <li key={`${index}-${notice}`}>{notice}</li>
                ))}
              </ul>
            </div>
          )}

          {form.draftRestored && (
            <div
              className="mb-6 flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-card px-4 py-3 text-sm text-text-secondary"
              role="status"
              data-testid="create-job-draft-banner"
            >
              <span>Restored your draft</span>
              <button
                type="button"
                onClick={form.discardDraft}
                className={`${buttonClassName} text-accent-soft hover:text-accent-soft-hover`}
              >
                Discard
              </button>
            </div>
          )}

          {/* Templates panel (Issue #1116) */}
          {address && (
            <section
              className="mb-6 border border-border-strong rounded-xl bg-surface-card p-4"
              data-testid="create-job-templates-panel"
            >
              <div className="flex items-center justify-between gap-3 mb-3">
                <h3 className="text-sm font-semibold text-text-primary">Job templates</h3>
                <button
                  type="button"
                  onClick={() => setShowSaveDialog(true)}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-1.5 text-xs bg-surface-field hover:bg-surface-raised border border-border-subtle text-text-primary px-3 py-1.5 rounded-lg transition disabled:opacity-50"
                >
                  Save as template
                </button>
              </div>

              {templates.length === 0 ? (
                <p className="text-xs text-text-disabled">
                  No saved templates. Save your current job configuration as a template to reuse it.
                </p>
              ) : (
                <div className="space-y-2">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg border border-border-subtle bg-surface-field hover:bg-surface-raised"
                    >
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="text-sm text-text-primary truncate">{tpl.name}</span>
                        <span className="text-[10px] text-text-muted truncate">
                          {tpl.freelancer.slice(0, 6)}… → {tpl.token.slice(0, 6)}…
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl)}
                          disabled={loading}
                          className="text-xs bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-text-primary px-2.5 py-1 rounded-lg transition"
                          title="Apply template"
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl.id)}
                          disabled={loading}
                          className="text-xs text-red-400 hover:text-red-300 disabled:opacity-50 px-2.5 py-1 rounded-lg transition"
                          title="Delete template"
                          aria-label={`Delete template ${tpl.name}`}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <WizardTabs active={form.activeSection} onSelect={form.setActiveSection} />

          {/*
           * Form-level error alert.
           * role="alert" is sufficient — it implies aria-live="assertive" and
           * aria-atomic="true". The outer wrapper is always rendered so AT
           * registers it before any content is injected, enabling reliable
           * announcement.
           */}
          <div
            id="form-error-region"
            aria-live="assertive"
            aria-atomic="true"
            aria-relevant="additions removals"
          >
            {error && (
              <div
                id="form-error"
                role="alert"
                className="mb-5 rounded-lg bg-danger border border-danger-soft/40 px-4 py-3 text-sm text-danger-soft animate-shake"
                data-testid="form-error-alert"
              >
                {error}
              </div>
            )}
          </div>

          <form
            onSubmit={form.handleSubmit}
            className="space-y-5 sm:space-y-6"
            data-testid="create-job-form"
            aria-label="Create new escrow job"
            aria-describedby={error ? "form-error" : undefined}
            aria-busy={loading}
            noValidate
          >
            <Details form={form} />
            <Milestones form={form} />
            <Review form={form} />

            <TxStatusBanner
              state={{ phase, error, txHash }}
              successMessage="Job created successfully! Redirecting to dashboard..."
            />

            {!address && (
              <p className="text-center text-sm text-text-muted" role="status" aria-live="polite">
                Connect your wallet to create a job
              </p>
            )}

            {address &&
              !form.review.agreed &&
              !form.scope.hasNoMilestones &&
              !form.scope.hasPartialMilestones &&
              !form.hasValidationErrors && (
                <p className="text-center text-sm text-text-muted" role="status" aria-live="polite">
                  Confirm the agreement in the review step to create a job.
                </p>
              )}

            {/*
             * Sticky footer on mobile so the submit button stays visible
             * without needing to scroll past the keyboard (Issue #46).
             * active:scale-[0.98] for tactile press feedback (Issue #45).
             */}
            <div
              className="
                sm:static sm:bg-transparent sm:border-0 sm:p-0 sm:shadow-none
                fixed bottom-0 left-0 right-0 z-20
                bg-surface-page border-t border-border-strong
                px-4 py-3
                sm:px-0 sm:py-0 sm:relative
              "
              style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
            >
              <button
                type="submit"
                disabled={form.isSubmitDisabled}
                aria-disabled={form.isSubmitDisabled}
                aria-label={loading ? "Creating job, please wait…" : "Create Job"}
                aria-describedby={error ? "form-error" : undefined}
                className={`${buttonClassName} w-full bg-accent hover:bg-accent-hover active:scale-[0.98] py-3 text-text-primary disabled:bg-accent disabled:hover:bg-accent`}
              >
                {loading ? (
                  <span className="inline-flex items-center justify-center gap-2">
                    <ButtonSpinner className="h-4 w-4" />
                    {getPhaseLabel(phase) || "Creating…"}
                  </span>
                ) : (
                  "Create Job"
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Bottom padding spacer — keeps form content clear of sticky button bar on mobile */}
        <div className="sm:hidden h-20" aria-hidden="true" />

        {/*
         * Save-as-template dialog (Issue #1116). Opens from the "Save as template"
         * button in the templates panel above.
         */}
        {showSaveDialog && address && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label="Save job as template"
          >
            <div
              className="inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setShowSaveDialog(false)}
              aria-hidden="true"
            />
            <div
              className="rounded-xl bg-surface-card p-6 shadow-2xl border border-border-strong w-full max-w-md"
            >
              <h3 className="text-sm font-semibold text-text-primary mb-3">Save as template</h3>
              <div className="space-y-3">
                <label
                  htmlFor="template-name"
                  className="block text-xs text-text-muted"
                >
                  Template name
                </label>
                <input
                  id="template-name"
                  autoFocus
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="e.g. Monthly USDC escrow"
                  className="w-full bg-surface-field border border-border-subtle rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSaveDialog(false)}
                  className="text-xs bg-surface-field hover:bg-surface-raised border border-border-subtle text-text-primary px-4 py-2 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveTemplate}
                  disabled={loading || !templateName.trim()}
                  className="text-xs bg-accent hover:bg-accent-hover disabled:opacity-50 text-text-primary px-4 py-2 rounded-lg transition"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
