"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CopyButton from "@/app/components/CopyButton";
import EmptyStateCard from "@/app/components/EmptyStateCard";
import Navbar from "@/app/components/Navbar";
import { reportApiResponse } from "@/app/lib/errorReporter";
import { shortAddress } from "@/app/lib/job_list_summary";
import { formatLastActive, parseArbitersResponse, type ArbiterSummary } from "@/app/lib/arbiters";
import { BACKEND_URL } from "@/app/lib/transactions";

const PAGE_SIZE = 20;

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 rounded";

/**
 * Arbiter directory (#1109): arbiters returned by `GET /api/arbiters`, in the
 * API's order (most disputes resolved first), paged with the API's cursor.
 * Selecting a row to open an arbiter profile is a separate issue.
 */
export default function ArbitersPage() {
  const [arbiters, setArbiters] = useState<ArbiterSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchPage = useCallback(async (cursor: string | null, append: boolean) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
      setError(null);
    }

    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (cursor) params.set("cursor", cursor);
      const res = await fetch(`${BACKEND_URL}/api/arbiters?${params.toString()}`, {
        signal: controller.signal,
      });
      reportApiResponse(res, "/api/arbiters");
      const payload: unknown = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!res.ok) throw new Error("Failed to load arbiters");
      const page = parseArbitersResponse(payload);
      if (controller.signal.aborted) return;
      setArbiters((prev) => (append ? [...prev, ...page.arbiters] : page.arbiters));
      setNextCursor(page.nextCursor);
      if (append) setLoadMoreError(null);
    } catch {
      if (controller.signal.aborted) return;
      if (append) {
        setLoadMoreError("Couldn't load more arbiters.");
      } else {
        setError("Couldn't load arbiters.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    // Initial fetch on mount; fetchPage sets loading state before awaiting.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchPage(null, false);
    return () => abortRef.current?.abort();
  }, [fetchPage]);

  return (
    <div className="min-h-screen bg-surface-page text-text-primary">
      <Navbar />
      <main
        id="main-content"
        tabIndex={-1}
        className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-6 sm:py-12"
      >
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold mb-4 sm:mb-6">Arbiters</h1>
        <p className="text-sm text-text-muted mb-6 max-w-2xl">
          Arbiters who have handled escrow jobs, most disputes resolved first. Copy an address to
          use it when creating a job.
        </p>

        {loading ? (
          <p className="text-sm text-text-muted" role="status">
            Loading arbiters…
          </p>
        ) : error ? (
          <div className="space-y-3">
            <p className="text-sm text-danger-soft" role="alert">
              {error}
            </p>
            <button
              type="button"
              onClick={() => void fetchPage(null, false)}
              data-testid="arbiters-retry"
              className={`px-4 py-2 rounded-lg border border-border-subtle bg-surface-card text-sm transition ${focusRing}`}
            >
              Retry
            </button>
          </div>
        ) : arbiters.length === 0 ? (
          <EmptyStateCard
            testId="arbiters-empty"
            ariaLabel="No arbiters"
            title="No arbiters yet"
            description="No arbiters have handled a job yet. Check back once disputes have been resolved."
            statusTitle
          />
        ) : (
          <>
            <ul className="space-y-3" aria-label="Arbiters">
              {arbiters.map((arbiter) => (
                <li
                  key={arbiter.address}
                  data-testid="arbiter-row"
                  className="border border-border-subtle rounded-lg bg-surface-card p-4 min-w-0"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                    <span className="font-mono text-sm break-all" title={arbiter.address}>
                      {shortAddress(arbiter.address)}
                    </span>
                    <CopyButton value={arbiter.address} label="Arbiter address" />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-5 min-w-0">
                    <div className="min-w-0">
                      <dt className="text-text-muted">Jobs</dt>
                      <dd className="font-mono text-text-primary">{arbiter.jobs}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-text-muted">Disputes resolved</dt>
                      <dd className="font-mono text-text-primary">{arbiter.disputesResolved}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-text-muted">Disputes raised</dt>
                      <dd className="font-mono text-text-primary">{arbiter.disputesRaised}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-text-muted">Splits</dt>
                      <dd className="font-mono text-text-primary">{arbiter.splits}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-text-muted">Last active</dt>
                      <dd className="text-text-primary">
                        {formatLastActive(arbiter.lastActiveAt)}
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            {loadMoreError && (
              <p className="mt-4 text-sm text-danger-soft" role="alert">
                {loadMoreError}
              </p>
            )}
            {nextCursor && (
              <button
                type="button"
                onClick={() => void fetchPage(nextCursor, true)}
                disabled={loadingMore}
                data-testid="arbiters-load-more"
                className={`mt-6 px-4 py-2 rounded-lg border border-border-subtle bg-surface-card text-sm transition disabled:opacity-50 disabled:cursor-not-allowed ${focusRing}`}
              >
                {loadingMore ? "Loading…" : "Load more arbiters"}
              </button>
            )}
          </>
        )}
      </main>
    </div>
  );
}
