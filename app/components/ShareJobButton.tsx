"use client";

import { useToast } from "@/app/context/ToastContext";
import { buildSiteUrl } from "@/app/lib/site_metadata";

/** Public job-page URL for a contract id (#1120): `<site url>/job?c=<contractId>`. */
export function buildJobShareUrl(contractId: string): string {
  const url = new URL("/job", buildSiteUrl());
  url.searchParams.set("c", contractId);
  return url.href;
}

interface ShareJobButtonProps {
  contractId: string;
  className?: string;
}

/**
 * "Share link" button for the job details (#1120). Offers the Web Share API
 * sheet where the browser has `navigator.share`; everywhere else it copies
 * the public job link and confirms with a toast.
 */
export default function ShareJobButton({ contractId, className = "" }: ShareJobButtonProps) {
  const { showToast } = useToast();
  const url = buildJobShareUrl(contractId);

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast("Job link copied to clipboard", "success");
    } catch {
      showToast("Could not copy job link", "error");
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Milestone Escrow job", url });
        return;
      } catch (err) {
        // The user dismissing the share sheet is not an error.
        if (err instanceof DOMException && err.name === "AbortError") return;
        // Any other share failure falls through to copying the link.
      }
    }
    await copyUrl();
  };

  return (
    <button
      type="button"
      onClick={() => void handleShare()}
      aria-label="Share link to this job"
      title="Share link to this job"
      data-testid="share-job-button"
      className={`shrink-0 text-xs text-text-muted hover:text-text-primary transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft ${className}`}
    >
      Share link
    </button>
  );
}
