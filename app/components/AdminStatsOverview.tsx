"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchStatsOverview } from "@/app/lib/admin";
import type { StatsOverview } from "@/app/lib/api_schemas";

type State =
  { phase: "loading" } | { phase: "error" } | { phase: "ready"; overview: StatsOverview };

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div
      className="rounded-lg border border-border-subtle bg-surface-field p-4 text-center"
      data-testid="admin-stat-card"
    >
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-semibold text-text-primary">{value}</dd>
    </div>
  );
}

/**
 * Platform overview for the admin page (#1114): job counts, a 30-day bar chart
 * of jobs created, and the same series as a table for screen readers.
 * Rendered only inside the admin gate, so it fetches only for admins.
 */
export default function AdminStatsOverview() {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetchStatsOverview({ signal: controller.signal }).then((overview) => {
      if (controller.signal.aborted) return;
      setState(overview ? { phase: "ready", overview } : { phase: "error" });
    });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ phase: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  return (
    <section
      data-testid="admin-stats-overview"
      aria-labelledby="admin-stats-heading"
      className="border border-border-strong rounded-xl bg-surface-card p-6 space-y-6"
    >
      <h2 id="admin-stats-heading" className="text-sm font-semibold text-text-primary">
        Platform overview
      </h2>

      {state.phase === "loading" && (
        <p className="text-sm text-text-muted" data-testid="admin-stats-loading">
          Loading overview…
        </p>
      )}

      {state.phase === "error" && (
        <div role="alert" className="space-y-2" data-testid="admin-stats-error">
          <p className="text-sm text-red-400">Could not load the platform overview.</p>
          <button
            type="button"
            onClick={retry}
            className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-accent-hover"
          >
            Retry
          </button>
        </div>
      )}

      {state.phase === "ready" && <Overview overview={state.overview} />}
    </section>
  );
}

function Overview({ overview }: { overview: StatsOverview }) {
  const { jobs, days } = overview;
  const max = Math.max(1, ...days.map((d) => d.jobsCreated));

  return (
    <>
      <dl data-testid="admin-stats-cards" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Open jobs" value={jobs.open} />
        <StatCard label="Closed jobs" value={jobs.closed} />
        <StatCard label="Disputed jobs" value={jobs.disputed} />
      </dl>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-text-primary">Jobs created (last 30 days)</h3>
        <div
          data-testid="admin-stats-chart"
          className="flex items-end gap-1 h-32"
          role="img"
          aria-label={`Jobs created per day over the last ${days.length} days; the table below lists the same figures.`}
        >
          {days.map((day) => (
            <div
              key={day.date}
              className="flex-1 bg-accent rounded-t min-h-[2px]"
              style={{ height: `${Math.round((day.jobsCreated / max) * 100)}%` }}
              title={`${day.date}: ${day.jobsCreated}`}
              data-testid="admin-stats-bar"
            />
          ))}
        </div>

        <details>
          <summary className="cursor-pointer text-xs text-text-muted">Show as table</summary>
          <div className="mt-2 max-h-64 overflow-auto">
            <table data-testid="admin-stats-table" className="w-full text-sm">
              <caption className="sr-only">Jobs created per day</caption>
              <thead>
                <tr className="border-b border-border-subtle text-text-muted">
                  <th scope="col" className="text-left p-2">
                    Date (UTC)
                  </th>
                  <th scope="col" className="text-right p-2">
                    Jobs created
                  </th>
                </tr>
              </thead>
              <tbody>
                {days.map((day) => (
                  <tr key={day.date} className="border-b border-border-subtle">
                    <td className="p-2 font-mono">{day.date}</td>
                    <td className="p-2 text-right">{day.jobsCreated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
      <p className="text-xs text-text-muted">Updated {overview.updatedAt}</p>
    </>
  );
}
