"use client";

import { startTransition, useCallback, useEffect, useId, useRef, useState } from "react";
import CopyButton from "@/app/components/CopyButton";
import TransactionHash from "@/app/components/TransactionHash";
import { reportApiResponse } from "@/app/lib/errorReporter";
import { shortAddress } from "@/app/lib/job_list_summary";
import { BACKEND_URL } from "@/app/lib/transactions";

/** On-chain cap on evidence entries per dispute (`MAX_DISPUTE_EVIDENCE_ENTRIES`). */
export const EVIDENCE_CAP = 10;

export interface DisputeEvidenceEntry {
  evidenceHash: string | null;
  submitter: string | null;
  /** Epoch seconds (or ms) the evidence event was indexed at. */
  timestamp: number | null;
  ledger: number | null;
  txHash: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function pickString(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return null;
}

function pickNumber(record: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return null;
}

/**
 * Normalizes one evidence entry from `GET /api/disputes/:disputeId/evidence`.
 * The backend sends camelCase with the hash also duplicated in snake_case
 * (`evidence_hash`); older shapes may only carry `hash`/`actor`, so both are
 * accepted rather than dropping the row.
 */
export function normalizeEvidenceEntry(raw: unknown): DisputeEvidenceEntry | null {
  const record = asRecord(raw);
  if (!record) return null;
  return {
    evidenceHash: pickString(record, ["evidenceHash", "evidence_hash", "hash", "evidence"]),
    submitter: pickString(record, ["submitter", "submitter_address", "submitterAddress", "actor"]),
    timestamp: pickNumber(record, ["timestamp", "submittedAt", "createdAt"]),
    ledger: pickNumber(record, ["ledger", "ledger_sequence", "ledgerSequence"]),
    txHash: pickString(record, ["txHash", "tx_hash", "transactionHash"]),
  };
}

/**
 * Extracts the entry list from the backend envelope
 * (`{ success: true, data: [...] }`), tolerating a bare array or a
 * `{ data: { evidence: [...] } }` wrapper.
 */
export function parseEvidenceResponse(payload: unknown): DisputeEvidenceEntry[] {
  const record = asRecord(payload);
  const candidates: unknown[] = [payload];
  if (record) {
    candidates.push(record.data);
    const data = asRecord(record.data);
    if (data) candidates.push(data.evidence, data.entries, data.evidenceList);
    candidates.push(record.evidence, record.entries);
  }
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate
        .map(normalizeEvidenceEntry)
        .filter((entry): entry is DisputeEvidenceEntry => entry !== null);
    }
  }
  return [];
}

export function shortHash(hash: string): string {
  return hash.length <= 16 ? hash : `${hash.slice(0, 8)}…${hash.slice(-8)}`;
}

/** Formats an indexed evidence timestamp (seconds or ms) in UTC. */
export function formatEvidenceTime(timestamp: number | null): string {
  if (timestamp === null) return "Unknown time";
  const ms = timestamp < 1e12 ? timestamp * 1000 : timestamp;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Collapsible list of the evidence submitted on a disputed milestone (#1107).
 *
 * The list is fetched lazily the first time it is expanded (never on mount),
 * and shows who submitted each entry, when, its (shortened, copyable) hash and
 * a transaction link via {@link TransactionHash}. Showing evidence file
 * content is out of scope here; this only lists what is on record.
 */
export default function DisputeEvidenceList({
  contractId,
  milestoneIndex,
  currentAddress = null,
}: {
  contractId: string;
  milestoneIndex: number;
  currentAddress?: string | null;
}) {
  const panelId = `dispute-evidence-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [expanded, setExpanded] = useState(false);
  const [entries, setEntries] = useState<DisputeEvidenceEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  // A different job/milestone reusing this card must not show stale entries.
  useEffect(() => {
    abortRef.current?.abort();
    loadedRef.current = false;
    startTransition(() => {
      setExpanded(false);
      setEntries(null);
      setError(null);
      setLoading(false);
    });
  }, [contractId, milestoneIndex]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const disputeId = encodeURIComponent(`${contractId}:${milestoneIndex}`);
      const res = await fetch(`${BACKEND_URL}/api/disputes/${disputeId}/evidence`, {
        signal: controller.signal,
      });
      reportApiResponse(res, "/api/disputes/:disputeId/evidence");
      const payload: unknown = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      const record = asRecord(payload);
      if (!res.ok || record?.success === false) {
        const message =
          (record && typeof record.error === "string" && record.error) ||
          "Couldn't load the evidence for this milestone.";
        throw new Error(message);
      }
      loadedRef.current = true;
      setEntries(parseEvidenceResponse(payload));
    } catch {
      if (controller.signal.aborted) return;
      setError("Couldn't load the evidence for this milestone.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [contractId, milestoneIndex]);

  const handleToggle = () => {
    const next = !expanded;
    setExpanded(next);
    if (next && !loadedRef.current) void load();
  };

  const toggleLabel = entries
    ? `Evidence (${entries.length} of ${EVIDENCE_CAP})`
    : "Show evidence";

  return (
    <div className="w-full" data-testid="dispute-evidence-list">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={expanded}
        aria-controls={panelId}
        data-testid="dispute-evidence-toggle"
        className="text-xs px-3 py-1.5 rounded-lg border border-border-subtle bg-surface-field text-text-primary hover:bg-surface-card transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
      >
        {expanded ? "Hide evidence" : toggleLabel}
      </button>

      {expanded && (
        <div id={panelId} className="mt-2 space-y-2" data-testid="dispute-evidence-panel">
          {loading ? (
            <p className="text-xs text-text-muted" role="status">
              Loading evidence…
            </p>
          ) : error ? (
            <div className="space-y-2">
              <p className="text-xs text-danger-soft" role="alert">
                {error}
              </p>
              <button
                type="button"
                onClick={() => void load()}
                data-testid="dispute-evidence-retry"
                className="text-xs px-3 py-1.5 rounded-lg border border-border-subtle bg-surface-field text-text-primary hover:bg-surface-card transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
              >
                Retry
              </button>
            </div>
          ) : entries && entries.length > 0 ? (
            <>
              <p
                className="text-xs text-text-muted"
                data-testid="dispute-evidence-count"
                aria-label={`${entries.length} of ${EVIDENCE_CAP} evidence entries submitted`}
              >
                {entries.length} of {EVIDENCE_CAP} evidence entries
              </p>
              <ul className="space-y-2">
                {entries.map((entry, i) => {
                  const isYou = !!currentAddress && entry.submitter === currentAddress;
                  const ms =
                    entry.timestamp === null
                      ? null
                      : entry.timestamp < 1e12
                        ? entry.timestamp * 1000
                        : entry.timestamp;
                  return (
                    <li
                      key={`${entry.txHash ?? "evidence"}-${entry.evidenceHash ?? i}-${i}`}
                      data-testid="dispute-evidence-entry"
                      className="rounded-lg border border-border-subtle bg-surface-field px-3 py-2 space-y-1 min-w-0"
                    >
                      <p className="text-xs text-text-primary flex flex-wrap items-center gap-x-2 gap-y-1">
                        {entry.submitter ? (
                          <>
                            <span>
                              Submitted by{" "}
                              <span className="font-mono" title={entry.submitter}>
                                {shortAddress(entry.submitter)}
                              </span>
                              {isYou && <span className="text-text-muted"> (you)</span>}
                            </span>
                            <CopyButton value={entry.submitter} label="Submitter address" />
                          </>
                        ) : (
                          <span className="text-text-muted">Unknown submitter</span>
                        )}
                        <time
                          className="text-text-muted"
                          dateTime={ms !== null ? new Date(ms).toISOString() : undefined}
                        >
                          {formatEvidenceTime(entry.timestamp)}
                        </time>
                        {entry.ledger !== null && (
                          <span className="text-text-muted">Ledger {entry.ledger}</span>
                        )}
                      </p>
                      {entry.evidenceHash && (
                        <p className="text-xs flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                          <span className="text-text-muted">Hash</span>
                          <span className="font-mono break-all text-text-primary">
                            {shortHash(entry.evidenceHash)}
                          </span>
                          <CopyButton value={entry.evidenceHash} label="Evidence hash" />
                        </p>
                      )}
                      {entry.txHash && <TransactionHash txHash={entry.txHash} />}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="text-xs text-text-muted" role="status">
              No evidence has been submitted for this milestone yet.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
