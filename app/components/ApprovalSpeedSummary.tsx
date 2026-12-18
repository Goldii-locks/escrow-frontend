"use client";

import { useEffect, useState } from "react";
import { BACKEND_URL } from "@/app/lib/transactions";
import { formatApprovalLine, type ApprovalSpeedResponse } from "@/app/lib/approval_speed";

interface ApprovalSpeedSummaryProps {
  address: string;
}

export function ApprovalSpeedSummary({ address }: ApprovalSpeedSummaryProps) {
  const [clientLine, setClientLine] = useState<string | null>(null);
  const [freelancerLine, setFreelancerLine] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchApprovalTimes = async () => {
      if (!address) {
        setLoading(false);
        return;
      }

      try {
        const res = await fetch(
          `${BACKEND_URL}/api/wallets/${encodeURIComponent(address)}/approval-times`
        );

        if (!active) return;

        if (res.status === 404) {
          // Route not deployed yet — fail silently so the dashboard still works
          setLoading(false);
          return;
        }

        if (!res.ok) {
          setError(`Failed to load approval times (${res.status})`);
          setLoading(false);
          return;
        }

        const json = await res.json();

        if (!active) return;

        if (json.success === false) {
          setError(json.error || "Failed to load approval times");
          setLoading(false);
          return;
        }

        const data: ApprovalSpeedResponse = json.data;

        const client = formatApprovalLine("client", data.asClient, "client");
        const freelancer = formatApprovalLine("freelancer", data.asFreelancer, "freelancer");

        setClientLine(client);
        setFreelancerLine(freelancer);
        setLoading(false);
      } catch (err) {
        if (!active) return;
        // Network error — fail silently so the dashboard still works
        setLoading(false);
      }
    };

    fetchApprovalTimes();

    return () => {
      active = false;
    };
  }, [address]);

  if (loading || (!clientLine && !freelancerLine)) {
    return null;
  }

  const lines = [clientLine, freelancerLine].filter((l): l is string => l !== null);

  if (lines.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="approval-speed-summary"
      className="mb-4 p-3 sm:p-4 bg-surface-card border border-border-subtle rounded-lg"
      role="region"
      aria-label="Approval speed summary"
    >
      <p className="text-xs font-semibold text-text-muted mb-2 uppercase tracking-wider">
        Approval Speed
      </p>
      <div className="space-y-1.5 text-sm text-text-secondary">
        {lines.map((line, index) => (
          <p key={index} className="whitespace-pre-wrap">
            {line}
          </p>
        ))}
      </div>
    </div>
  );
}