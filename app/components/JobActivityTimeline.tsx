"use client";

import { useCallback, useEffect, useState } from "react";
import LoadingSkeleton from "./LoadingSkeleton";
import {
  HistoryEvent,
  HistoryResponse,
  mapHistoryEvent,
  parseHistoryResponse,
} from "@/app/lib/api_schemas";

interface JobActivityTimelineProps {
  /** Identifier of the escrow job/contract whose activity to display. */
  contractId: string;
  /** Optional API endpoint override. */
  apiEndpoint?: string;
  /** Optional initial events override (skips the backend query). */
  initialEvents?: HistoryEvent[];
  /** Optional external loading flag. */
  isLoading?: boolean;
  className?: string;
}

/** Number of placeholder rows rendered while the activity loads. */
const ACTIVITY_SKELETON_ROWS = 3;

/** Shape of an event after mapping, used for rendering and state. */
type MappedHistoryEvent = ReturnType<typeof mapHistoryEvent>;

/**
 * Timeline of activity events logged against an escrow job.
 *
 * Fetches `GET /api/jobs/:contractId/history?includeTotal=true`, validates the
 * payload with a Zod schema, maps camelCase backend fields onto the rendered
 * cards, and pages newest-first using `nextCursor`. Shows a skeleton while
 * loading and an error banner when the backend response cannot be parsed.
 */
export default function JobActivityTimeline({
  contractId,
  apiEndpoint,
  initialEvents,
  isLoading: externalLoading = false,
  className = "",
}: JobActivityTimelineProps) {
  const [events, setEvents] = useState<MappedHistoryEvent[]>(() =>
    (initialEvents ?? []).map(mapHistoryEvent),
  );
  const [loading, setLoading] = useState<boolean>(!initialEvents);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(true);

  const buildUrl = useCallback(
    (next: string | null): string => {
      const base =
        apiEndpoint ||
        `${typeof process !== "undefined" && process.env.NEXT_PUBLIC_BACKEND_URL
          ? process.env.NEXT_PUBLIC_BACKEND_URL
          : "http://localhost:3001"
        }/api/jobs/${encodeURIComponent(contractId)}/history`;
      return `${base}?includeTotal=true${next ? `&cursor=${encodeURIComponent(next)}` : ""}`;
    },
    [apiEndpoint, contractId],
  );

  const loadPage = useCallback(
    async (next: string | null, append: boolean): Promise<void> => {
      setLoading(true);
      setError(null);

      try {
        const res = await fetch(buildUrl(next), { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        const parsed: HistoryResponse = parseHistoryResponse(body);
        const nextEvents = parsed.data.events.map(mapHistoryEvent);

        if (append) {
          setEvents((prev) => [...prev, ...nextEvents]);
        } else {
          setEvents(nextEvents);
        }

        setCursor(parsed.data.nextCursor ?? null);
        setHasMore(!!parsed.data.nextCursor);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load activity.",
        );
      } finally {
        setLoading(false);
      }
    },
    [buildUrl],
  );

  useEffect(() => {
    if (initialEvents) return;

    let isMounted = true;
    const controller = new AbortController();

    fetch(buildUrl(null), { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        const parsed: HistoryResponse = parseHistoryResponse(body);
        const nextEvents = parsed.data.events.map(mapHistoryEvent);
        if (!isMounted) return;
        setEvents(nextEvents);
        setCursor(parsed.data.nextCursor ?? null);
        setHasMore(!!parsed.data.nextCursor);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(
          err instanceof Error ? err.message : "Failed to load activity.",
        );
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [contractId, apiEndpoint, initialEvents, buildUrl]);

  const loadMore = useCallback(() => {
    if (loading || !hasMore || !cursor) return;
    loadPage(cursor, true);
  }, [loading, hasMore, cursor, loadPage]);

  if (externalLoading || (loading && !initialEvents)) {
    return (
      <div
        className={`space-y-4 rounded-xl border border-gray-800 bg-gray-900/60 p-6 ${className}`}
        aria-busy="true"
        aria-label="Loading job activity"
        data-testid="job-activity-loading-skeletons"
      >
        <div className="h-6 w-48 animate-pulse rounded bg-gray-700/60" />
        {Array.from({ length: ACTIVITY_SKELETON_ROWS }, (_, i) => (
          <LoadingSkeleton
            key={i}
            className="h-16 w-full"
            aria-label="Activity event placeholder"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className={`rounded-xl border border-red-500/30 bg-red-950/20 p-6 text-center text-red-200 ${className}`}
        data-testid="job-activity-error"
      >
        <h3 className="text-lg font-semibold text-white">Unable to load activity</h3>
        <p className="mt-2 text-sm text-red-300">{error}</p>
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <p
        className={`py-8 text-center text-sm text-gray-500 ${className}`}
        data-testid="job-activity-empty"
      >
        No activity recorded for this job.
      </p>
    );
  }

  // Newest first: backend returns newest-first already, keep that order.
  const latestTimestamp =
    events.length > 0
      ? Math.max(...events.map((e) => new Date(e.timestamp).getTime()))
      : null;

  return (
    <section
      className={`rounded-xl border border-gray-800 bg-gray-900/60 p-6 text-gray-200 ${className}`}
      data-testid="job-activity-timeline"
      aria-label="Job activity"
    >
      <header className="flex flex-col gap-2 border-b border-gray-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Job Activity</h2>
          <p className="text-xs text-gray-500">Contract #{contractId}</p>
        </div>
        {hasMore && (
          <button
            type="button"
            onClick={loadMore}
            data-testid="job-activity-load-more"
            className="min-h-[44px] rounded-lg border border-gray-700 px-4 text-sm text-white hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Load more
          </button>
        )}
      </header>

      <ol className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6 xl:grid-cols-3" data-testid="job-activity-grid">
        {events.map((mapped) => (
          <li
            key={mapped.id}
            data-testid={`job-activity-event-${mapped.id}`}
            className="min-w-0 rounded-lg border border-gray-800 bg-gray-950/40 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <h4 className="truncate text-sm font-semibold text-white">
                  {mapped.type}
                </h4>
                <time
                  dateTime={mapped.timestamp}
                  className="font-mono text-xs text-gray-500"
                >
                  {new Date(mapped.timestamp).toLocaleDateString()}
                </time>
              </div>
              <span className="text-xs font-mono text-gray-400">
                ledger {mapped.ledger}
              </span>
            </div>
            <p className="mt-1 break-words text-xs text-gray-300">
              {mapped.data ? JSON.stringify(mapped.data) : ""}
            </p>
            <p className="mt-1 text-[11px] uppercase tracking-wider text-gray-500">
              tx {mapped.txHash}
            </p>
          </li>
        ))}
      </ol>

      <p
        className="mt-4 text-xs text-gray-500"
        data-testid="job-activity-summary"
      >
        Showing {events.length} event{events.length !== 1 ? "s" : ""}
        {latestTimestamp !== null &&
          ` • latest ${new Date(latestTimestamp).toLocaleDateString()}`}
      </p>
    </section>
  );
}
