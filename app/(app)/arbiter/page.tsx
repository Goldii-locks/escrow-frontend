"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BACKEND_URL } from "@/app/lib/transactions";
import { formatBaseUnits } from "@/app/lib/amounts";
import { shortAddress } from "@/app/lib/job_list_summary";
import Navbar from "@/app/components/Navbar";

interface ArbiterProfileData {
  address: string;
  summary: {
    disputes: number;
    open: number;
    released: number;
    refunded: number;
    split: number;
    escalated: number;
  };
  disputes: Array<{
    contractId: string;
    milestoneIndex: number;
    raisedAt: number;
    resolvedAt: number | null;
    resolutionSeconds: number | null;
    outcome: "released" | "refunded" | "split" | "open";
    evidenceCount: number;
    escalated: boolean;
  }>;
  nextCursor: string | null;
}

interface ArbiterProfileResponse {
  success: boolean;
  data: ArbiterProfileData;
  error?: string;
}

const OUTCOME_LABELS: Record<string, { label: string; color: string }> = {
  released: { label: "Released to freelancer", color: "text-success-soft" },
  refunded: { label: "Refunded to client", color: "text-danger-soft" },
  split: { label: "Split between parties", color: "text-warning-soft" },
  open: { label: "Open", color: "text-text-muted" },
};

const OUTCOME_COLORS: Record<string, string> = {
  released: "bg-success/20 border-success-soft text-success-soft",
  refunded: "bg-danger/20 border-danger-soft text-danger-soft",
  split: "bg-warning/20 border-warning-soft text-warning-soft",
  open: "bg-surface-field border-border-subtle text-text-muted",
};

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "—";
  const hours = seconds / 3600;
  if (hours < 1) {
    const minutes = Math.round(seconds / 60);
    return `${minutes}m`;
  }
  if (hours < 24) {
    return `${hours.toFixed(1)}h`;
  }
  const days = hours / 24;
  return `${days.toFixed(1)}d`;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function ArbiterProfilePage() {
  const [profile, setProfile] = useState<ArbiterProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [cursor, setCursor] = useState<string | null>(null);

  // Get address from query parameter
  const address = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("a") : null;

  const fetchProfile = async (pageNum = 1, cursorParam: string | null = null) => {
    if (!address) return;

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({ limit: "20" });
      if (cursorParam) params.set("cursor", cursorParam);

      const res = await fetch(`${BACKEND_URL}/api/arbiters/${encodeURIComponent(address)}?${params.toString()}`);

      if (res.status === 404) {
        setError("Arbiter not found");
        setLoading(false);
        return;
      }

      if (!res.ok) {
        setError(`Failed to load profile (${res.status})`);
        setLoading(false);
        return;
      }

      const json = await res.json();

      if (json.success === false) {
        setError(json.error || "Failed to load profile");
        setLoading(false);
        return;
      }

      setProfile(json.data);
      setCursor(json.data.nextCursor);
    } catch (err) {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (address) {
      fetchProfile();
    }
  }, [address]);

  const handleLoadMore = () => {
    if (cursor) {
      setPage((p) => p + 1);
      fetchProfile(page + 1, cursor);
    }
  };

  if (!address) {
    return (
      <div className="min-h-screen bg-surface-page text-text-primary">
        <Navbar />
        <main className="w-full max-w-3xl mx-auto px-3 sm:px-6 py-6 sm:py-12">
          <div className="text-center py-12">
            <h1 className="text-xl font-semibold text-text-primary mb-2">Arbiter Profile</h1>
            <p className="text-text-muted">No arbiter address provided. Use <code>?a=G...</code> parameter.</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-page text-text-primary">
      <Navbar />
      <main className="w-full max-w-3xl mx-auto px-3 sm:px-6 py-6 sm:py-12">
        {loading && !profile ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-8 bg-surface-field rounded w-1/3" />
            <div className="h-4 bg-surface-field rounded w-1/2" />
            <div className="h-4 bg-surface-field rounded w-1/2" />
            <div className="h-32 bg-surface-field rounded" />
          </div>
        ) : error && !profile ? (
          <div className="text-center py-12">
            <h1 className="text-xl font-semibold text-text-primary mb-2">Arbiter Profile</h1>
            <p className="text-text-muted mb-4">{error}</p>
            <Link
              href="/"
              className="text-accent-soft hover:text-accent-soft-hover underline-offset-2 hover:underline"
            >
              Back to dashboard
            </Link>
          </div>
        ) : profile ? (
          <>
            <div className="mb-6">
              <Link
                href="/"
                className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text-primary mb-4"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="19" y1="12" x2="5" y2="12" />
                  <polyline points="12 19 5 12 12 5" />
                </svg>
                Back to dashboard
              </Link>
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">
                    Arbiter {shortAddress(profile.address)}
                  </h1>
                  <p className="text-text-muted mt-1 font-mono text-sm">{profile.address}</p>
                </div>
                <button
                  className="px-3 py-1.5 text-sm font-medium bg-accent/10 border border-accent-soft text-accent-soft rounded-lg hover:bg-accent/20 transition"
                >
                  Copy Address
                </button>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              <SummaryCard
                label="Total Disputes"
                value={profile.summary.disputes}
                icon="⚖️"
              />
              <SummaryCard
                label="Open"
                value={profile.summary.open}
                icon="⏳"
                color="text-text-muted"
              />
              <SummaryCard
                label="Released"
                value={profile.summary.released}
                icon="✅"
                color="text-success-soft"
              />
              <SummaryCard
                label="Refunded"
                value={profile.summary.refunded}
                icon="↩️"
                color="text-danger-soft"
              />
              <SummaryCard
                label="Split"
                value={profile.summary.split}
                icon="✂️"
                color="text-warning-soft"
              />
              <SummaryCard
                label="Escalated"
                value={profile.summary.escalated}
                icon="⬆️"
                color="text-info-soft"
              />
            </div>

            {/* Disputes Table */}
            <div className="bg-surface-card border border-border-subtle rounded-xl overflow-hidden">
              <div className="p-4 border-b border-border-subtle">
                <h2 className="text-lg font-semibold text-text-primary">Dispute History</h2>
              </div>

              {profile.disputes.length === 0 ? (
                <div className="p-8 text-center text-text-muted">
                  <p>No disputes found for this arbiter.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" role="table">
                    <thead>
                      <tr className="text-left text-text-muted border-b border-border-subtle bg-surface-field/50">
                        <th className="p-3 font-medium">Contract</th>
                        <th className="p-3 font-medium">Milestone</th>
                        <th className="p-3 font-medium">Raised</th>
                        <th className="p-3 font-medium">Resolved</th>
                        <th className="p-3 font-medium">Duration</th>
                        <th className="p-3 font-medium">Outcome</th>
                        <th className="p-3 font-medium">Evidence</th>
                        <th className="p-3 font-medium">Escalated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.disputes.map((dispute) => (
                        <tr key={dispute.contractId} className="border-b border-border-subtle/50 last:border-b-0">
                          <td className="p-3 font-mono text-xs">
                            <Link
                              href={`/dashboard?search=${dispute.contractId}`}
                              className="text-accent-soft hover:text-accent-soft-hover truncate block max-w-xs"
                            >
                              {shortAddress(dispute.contractId)}
                            </Link>
                          </td>
                          <td className="p-3 text-text-secondary">{dispute.milestoneIndex}</td>
                          <td className="p-3 text-text-secondary">{formatDate(dispute.raisedAt)}</td>
                          <td className="p-3 text-text-secondary">
                            {dispute.resolvedAt ? formatDate(dispute.resolvedAt) : "—"}
                          </td>
                          <td className="p-3 font-mono text-text-secondary">{formatDuration(dispute.resolutionSeconds)}</td>
                          <td className="p-3">
                            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${OUTCOME_COLORS[dispute.outcome]}`}>
                              {OUTCOME_LABELS[dispute.outcome]?.label ?? dispute.outcome}
                            </span>
                          </td>
                          <td className="p-3 text-text-secondary">{dispute.evidenceCount}</td>
                          <td className="p-3 text-center">
                            {dispute.escalated ? (
                              <span className="inline-flex items-center justify-center w-5 h-5 text-warning-soft" title="Escalated">
                                ⬆️
                              </span>
                            ) : (
                              <span className="text-text-disabled">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {cursor && (
                <div className="p-4 border-t border-border-subtle bg-surface-field/50">
                  <button
                    onClick={handleLoadMore}
                    disabled={loading}
                    className="w-full px-4 py-2 text-sm font-medium bg-accent/10 border border-accent-soft text-accent-soft rounded-lg hover:bg-accent/20 transition disabled:opacity-50"
                  >
                    {loading ? "Loading…" : "Load more disputes"}
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  color = "text-text-primary",
}: {
  label: string;
  value: number;
  icon: string;
  color?: string;
}) {
  return (
    <div className="bg-surface-card border border-border-subtle rounded-lg p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-text-muted">{label}</p>
          <p className={`text-2xl font-bold ${color}`}>{value}</p>
        </div>
        <span className="text-2xl">{icon}</span>
      </div>
    </div>
  );
}