"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useWallet } from "@/app/context/WalletContext";
import { useToast } from "@/app/context/ToastContext";
import Navbar from "@/app/components/Navbar";
import MilestoneCard from "@/app/components/MilestoneCard";
import CopyButton from "@/app/components/CopyButton";
import ShareJobButton from "@/app/components/ShareJobButton";
import EmailNotificationsForm from "@/app/components/EmailNotificationsForm";
import LoadingSkeleton from "@/app/components/LoadingSkeleton";
import EmptyStateCard from "@/app/components/EmptyStateCard";
import JobActivityTimeline from "@/app/components/JobActivityTimeline";
import NeedsActionPanel from "@/app/components/NeedsActionPanel";
const DisputeRaiseModal = dynamic(() => import("@/app/components/DisputeRaiseModal"), {
  ssr: false,
});
const BatchApproveModal = dynamic(() => import("@/app/components/BatchApproveModal"), {
  ssr: false,
});
import RecoverExcessFunds from "@/app/components/RecoverExcessFunds";
import ApprovalSpeedSummary from "@/app/components/ApprovalSpeedSummary";
import WalletActivityPanel from "@/app/components/WalletActivityPanel";
import { ArbiterPanelPlaceholder } from "@/app/components/ArbiterActionPanel";
import { getArbiterJobEmptyState } from "@/app/lib/arbiter_action_panel";
import { useActionStates } from "@/app/hooks/useActionStates";
import { BACKEND_URL, runContractAction, submitContractTransaction } from "@/app/lib/transactions";
import {
  fetchCurrentLedger,
  fetchJobStateFromContract,
  isIndexerStale,
} from "@/app/lib/contract_job_state";
import JobAcceptancePanel from "@/app/components/JobAcceptancePanel";
import {
  acceptanceBlockedMessage,
  fetchJobAcceptance,
  isJobAccepted,
  mergeAcceptance,
  type JobAcceptance,
} from "@/app/lib/job_acceptance";
import {
  fetchAllAutoReleaseDeadlines,
  getJobAutoReleaseDeadlines,
} from "@/app/lib/batchAutoRelease";
import EscrowLockBanner from "@/app/components/EscrowLockBanner";
import { getEscrowLockState } from "@/app/lib/escrow_lock_state";
const DeliverableAttachModal = dynamic(() => import("@/app/components/DeliverableAttachModal"), {
  ssr: false,
});
const AddEvidenceModal = dynamic(() => import("@/app/components/AddEvidenceModal"), { ssr: false });
import RefundPanel from "@/app/components/RefundPanel";
import CancelEscrowPanel from "@/app/components/CancelEscrowPanel";
import ExtendMilestoneDeadlinePanel from "@/app/components/ExtendMilestoneDeadlinePanel";
const RefundConfirmModal = dynamic(() => import("@/app/components/RefundConfirmModal"), {
  ssr: false,
});
import ReplaceArbiterPanel from "@/app/components/ReplaceArbiterPanel";
import RotateFreelancerPanel from "@/app/components/RotateFreelancerPanel";
import WithdrawToPanel from "@/app/components/WithdrawToPanel";
import {
  JobListResponseSchema,
  JobDetailResponseSchema,
  validateResponse,
  type Job,
} from "@/app/lib/api_schemas";
import { normalizeJob, parsePageResponse } from "@/app/lib/job_list_response";
import { reportApiResponse, reportClientError } from "@/app/lib/errorReporter";
import {
  formatLatestActivity,
  formatMilestoneProgress,
  getCounterparty,
  getJobLabel,
  getJobRoles,
  roleLabel,
  setJobLabel,
  shortAddress,
} from "@/app/lib/job_list_summary";
import { hashDisputeReason, hashResolutionDecision } from "@/app/lib/dispute_reason";
import DisputeReasonBackupPanel from "@/app/components/DisputeReasonBackupPanel";
import { canFund } from "@/app/lib/milestone_actions";
import { storeDeliverable, type DeliverablePayload } from "@/app/lib/deliverable_store";
import { fetchArbiterFeeBps } from "@/app/lib/arbiter_fee";
import {
  MAX_BATCH_APPROVALS,
  buildApproveMilestonesArgs,
  getBatchApprovalTotal,
  pruneBatchSelection,
  shouldOfferBatchApproval,
  toggleBatchSelection,
  validateBatchSelection,
} from "@/app/lib/batch_approval";
import { buildSweepExcessArgs } from "@/app/lib/sweep_excess";
import { getSafeStorage } from "@/app/lib/safe_storage";

/** Parsed job-list page returned by fetchJobs / fetchJobsData. */
type JobsPage = ReturnType<typeof parsePageResponse>;

/**
 * Snapshot of the list-summary fields that change once the indexer sees a
 * transaction (latest ledger, released count, funded flag). Issue #826: the
 * updating poll compares this before/after each refetch to decide whether
 * the indexer has actually caught up.
 */
function jobUpdateFingerprint(job: Job): string {
  return `${job.latestLedger ?? ""}:${job.releasedCount ?? ""}:${job.funded ? 1 : 0}`;
}

/** Action key for the batch `approve_milestones` transaction (#899). */
const BATCH_APPROVE_KEY = "approve-batch";

type RoleFilter = "all" | "client" | "freelancer" | "arbiter";

/**
 * Builds a per-job action key so state is never shared across contracts.
 *
 * Without the jobId prefix, `approve-0` on job A and `approve-0` on job B
 * resolve to the same key: job B shows "Submitting…" and its button is
 * disabled while job A's transaction is in flight (#891).
 *
 * @example actionKey("C123", "approve", 0) → "C123:approve:0"
 * @example actionKey("C123", "fund")       → "C123:fund"
 */
function actionKey(jobId: string, kind: string, index?: number): string {
  return index === undefined ? `${jobId}:${kind}` : `${jobId}:${kind}:${index}`;
}

const roleFilterLabels: Array<{ id: RoleFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "client", label: "As Client" },
  { id: "freelancer", label: "As Freelancer" },
  { id: "arbiter", label: "As Arbiter" },
];

export default function Dashboard() {
  const { address, signTransaction, connect, isConnecting, registerPendingAction } = useWallet();
  const { showToast } = useToast();
  const [fetchLoading, setFetchLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [needsActionVersion, setNeedsActionVersion] = useState(0);
  const [jobLabels, setJobLabels] = useState<Record<string, string>>({});
  const [jobDetails, setJobDetails] = useState<Record<string, Job>>({});
  const [detailsLoading, setDetailsLoading] = useState<Record<string, boolean>>({});
  const [detailsError, setDetailsError] = useState<Record<string, string>>({});
  /** Jobs whose milestone data came from the contract directly (#895). */
  const [contractFallbackIds, setContractFallbackIds] = useState<Set<string>>(new Set());
  /**
   * Job acceptance per contract (#802), rebuilt from the indexed
   * `acceptjob` / `acceptarb` events. `null` = could not be read.
   */
  const [jobAcceptance, setJobAcceptance] = useState<Record<string, JobAcceptance | null>>({});
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(() => {
    const stored = getSafeStorage().getItem("dashboard_page_size");
    const parsed = stored ? Number(stored) : NaN;
    return [5, 10, 25, 50].includes(parsed) ? parsed : 5;
  });
  const [total, setTotal] = useState(0);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [stateFilter, setStateFilter] = useState<"all" | "open" | "closed">("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  /** Opaque cursor stack for cursor-based paging (#1125). cursors[i] is the
   * cursor param used to fetch page i+1. cursors[0] is null (first page). */
  const [cursorStack, setCursorStack] = useState<Array<string | null>>([null]);
  const [cursorIndex, setCursorIndex] = useState(0);
  /** nextCursor from the last response (null = no more pages). */
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  /** Whether the backend returned nextCursor, meaning cursor paging is active. */
  const [cursorMode, setCursorMode] = useState(false);
  // Mirrors of the cursor state so fetchJobsData can read the latest values
  // without refetching every time paging bookkeeping changes.
  const cursorModeRef = useRef(false);
  const cursorStackRef = useRef<Array<string | null>>([null]);
  useEffect(() => {
    cursorModeRef.current = cursorMode;
    cursorStackRef.current = cursorStack;
  }, [cursorMode, cursorStack]);
  const [disputeModalOpen, setDisputeModalOpen] = useState(false);
  const [disputeMilestoneIndex, setDisputeMilestoneIndex] = useState<number | null>(null);
  // #804: the contract only ever sees the reason's hash. This is the one
  // chance the user gets to save the text itself, right after it's hashed
  // and submitted.
  const [disputeReasonBackup, setDisputeReasonBackup] = useState<{
    reason: string;
    hash: string;
  } | null>(null);
  /** #823: deliverable attach flow for "Mark delivered". */
  const [deliverableModalOpen, setDeliverableModalOpen] = useState(false);
  const [deliverableMilestoneIndex, setDeliverableMilestoneIndex] = useState<number | null>(null);
  /** #820: evidence attach flow for a disputed milestone. */
  const [evidenceModalOpen, setEvidenceModalOpen] = useState(false);
  const [evidenceMilestoneIndex, setEvidenceMilestoneIndex] = useState<number | null>(null);

  const storeOffChainAttachmentBestEffort = (
    contractId: string,
    milestoneIndex: number,
    payload: DeliverablePayload,
    kind: "deliverable" | "evidence"
  ) => {
    const reportFailure = () => {
      reportClientError({
        source: "api",
        message: `Off-chain ${kind} storage failed for contract ${contractId}, milestone ${milestoneIndex}`,
      });
      showToast(
        kind === "deliverable"
          ? "Delivered on-chain, but the attachment could not be saved"
          : "Submitted on-chain, but the attachment could not be saved",
        "warning"
      );
    };

    void storeDeliverable(contractId, milestoneIndex, payload).then((stored) => {
      if (!stored) reportFailure();
    }, reportFailure);
  };
  /** #821: refund confirm flow. */
  const [refundConfirmOpen, setRefundConfirmOpen] = useState(false);
  const [refundAction, setRefundAction] = useState<{
    kind: "withdraw_unaccepted" | "reclaim_overdue";
    index: number | null;
    amountStroops: string;
  } | null>(null);
  /** Delivered milestones selected for batch approval, keyed by job (#899). */
  const [batchSelection, setBatchSelection] = useState<{ jobId: string | null; indices: number[] }>(
    { jobId: null, indices: [] }
  );
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  /** Arbiter fee (bps) per job; null = unreadable, absent = not read yet (#900). */
  const [arbiterFeeBps, setArbiterFeeBps] = useState<Record<string, number | null>>({});
  /**
   * #888: a job opened from "Needs your action" that isn't on the current
   * list page is shown at the top of the list until the user moves on.
   */
  const [pinnedJob, setPinnedJob] = useState<Job | null>(null);
  const pinnedJobIdRef = useRef<string | null>(null);
  /** Job and milestone to scroll to and highlight after opening from the panel. */
  const [focusTarget, setFocusTarget] = useState<{
    jobId: string;
    milestoneIndex: number | null;
    nonce: number;
  } | null>(null);
  const lastFocusNonceRef = useRef<number | null>(null);

  const { getState, isPending, setPhase, setError: setActionError, setTxHash } = useActionStates();

  /**
   * Issue #670: track which job rows are showing "Updating…" after a
   * successful action, while the backend indexer catches up.
   */
  const [updatingJobIds, setUpdatingJobIds] = useState<Set<string>>(new Set());

  /** Active backoff-poll cancel functions, keyed by jobId. */
  const updatingPollerRefs = useRef<Map<string, () => void>>(new Map());

  // ── Polling reliability refs ──────────────────────────────────────────────
  /** AbortController for the in-flight fetchJobs request. */
  const jobsAbortRef = useRef<AbortController | null>(null);
  /** AbortController for the in-flight fetchJobDetails request. */
  const detailsAbortRef = useRef<AbortController | null>(null);
  /** Monotonically-increasing counter; stale responses are dropped. */
  const jobsRequestIdRef = useRef(0);
  const detailsRequestIdRef = useRef(0);
  /** Job whose detail request is the current one. */
  const detailsJobIdRef = useRef<string | null>(null);
  /**
   * Rolling window of the last 3 fetchJobs response fingerprints.
   * We use a cheap JSON-length + first-id hash — good enough to detect
   * "nothing changed" without a full deep-equal.
   */
  const jobsResponseHistory = useRef<string[]>([]);
  /** Current poll interval multiplier (1 = 30 s, 2 = 60 s, 3 = 90 s, cap 4 = 120 s). */
  const pollBackoffRef = useRef(1);
  // ─────────────────────────────────────────────────────────────────────────

  const totalPages = cursorMode
    ? Math.max(1, cursorStack.length)
    : Math.max(1, Math.ceil((total || jobs.length || 1) / limit));

  /**
   * Client-side search filter (#684). Filters the loaded jobs by substring
   * across contract ID, counterparty addresses, and token symbol. The
   * backend ignored the old contractId param, so we do this here instead.
   */
  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter((job) => {
      const haystack = [job.id, job.client, job.freelancer, job.arbiter, job.tokenSymbol ?? ""]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [jobs, searchQuery]);

  const isFiltering = searchQuery.trim().length > 0;

  /** The list as rendered: the filtered page, plus a job pinned from the panel. */
  const displayedJobs = useMemo(() => {
    if (!pinnedJob || filteredJobs.some((job) => job.id === pinnedJob.id)) return filteredJobs;
    return [pinnedJob, ...filteredJobs];
  }, [filteredJobs, pinnedJob]);

  /**
   * Issue #826: core data-fetching function that returns the parsed page so
   * callers (including startUpdatingPoll) can inspect the result without
   * depending on React state settling.
   */
  /**
   * `keepOnError` is set by background polls: a failed refresh then keeps the
   * last good jobs on screen and only raises the error banner (#1038).
   */
  const fetchJobsData = useCallback(
    async (keepOnError = false): Promise<JobsPage | null> => {
      if (!address) return null;

      // Abort any in-flight request and issue a fresh one.
      jobsAbortRef.current?.abort();
      const controller = new AbortController();
      jobsAbortRef.current = controller;

      // Capture the sequence number for this request.
      jobsRequestIdRef.current += 1;
      const requestId = jobsRequestIdRef.current;

      try {
        const params = new URLSearchParams();

        if (cursorModeRef.current) {
          // Cursor-based paging: send the cursor for the current page (null = first page).
          const cursor = cursorStackRef.current[cursorIndex];
          if (cursor) params.set("cursor", cursor);
          // Backend search (q) instead of client-side filtering.
          const q = searchQuery.trim();
          if (q) params.set("q", q);
          if (roleFilter !== "all") params.set("role", roleFilter);
          if (stateFilter !== "all") params.set("state", stateFilter);
          params.set("limit", String(limit));
        } else {
          // Numbered pages with local search (legacy backend without nextCursor).
          params.set("page", String(page));
          params.set("limit", String(limit));
          if (roleFilter !== "all") params.set("role", roleFilter);
          if (stateFilter !== "all") params.set("state", stateFilter);
        }

        const res = await fetch(
          `${BACKEND_URL}/api/jobs/by-wallet/${encodeURIComponent(address)}?${params.toString()}`,
          { signal: controller.signal }
        );

        // Drop stale responses (a newer request already completed).
        if (requestId !== jobsRequestIdRef.current) return null;

        reportApiResponse(res, "/api/jobs/by-wallet/:address");
        if (res.status === 429) {
          setError("You're doing that too fast. Please wait a moment and try again.");
          if (!keepOnError) setJobs([]);
          return null;
        }
        const rawData: unknown = await res.json();

        // Drop stale responses again after the body read.
        if (requestId !== jobsRequestIdRef.current) return null;

        const endpoint = `/api/jobs/by-wallet/${address}`;
        const data = validateResponse(JobListResponseSchema, rawData, endpoint);

        if (data.success === false) {
          setError(data.error || "Failed to fetch jobs");
          if (!keepOnError) {
            setJobs([]);
            setTotal(0);
            setExpandedJobId(null);
          }
          return null;
        }

        // Clear error only on a successful fetch so the Retry button stays
        // visible (and disabled) while the request is in flight (#682).
        setError(null);
        const parsed = parsePageResponse(data);

        // Detect cursor mode: backend returns nextCursor → cursor paging active.
        // Stay in cursor mode on the last page (no nextCursor); only fall back to
        // numbered pages when the first page comes back without one.
        if (parsed.nextCursor !== null) setCursorMode(true);
        else if (cursorIndex === 0) setCursorMode(false);
        setNextCursor(parsed.nextCursor ?? null);

        // ── Identical-data backoff (#581) ──────────────────────────────────
        // Fingerprint: total count + first job id + last job id (cheap proxy
        // for "the list changed"). Reset backoff on any change.
        const fingerprint = `${parsed.total}:${parsed.jobs[0]?.id ?? ""}:${parsed.jobs[parsed.jobs.length - 1]?.id ?? ""}`;
        const history = jobsResponseHistory.current;
        history.push(fingerprint);
        if (history.length > 3) history.shift();

        const allIdentical = history.length === 3 && history.every((h) => h === history[0]);
        if (allIdentical) {
          // Widen the effective interval (capped at 4× = 120 s).
          pollBackoffRef.current = Math.min(pollBackoffRef.current + 1, 4);
        } else {
          pollBackoffRef.current = 1;
        }
        // ──────────────────────────────────────────────────────────────────

        setJobs(parsed.jobs);

        if (cursorModeRef.current || parsed.nextCursor !== null) {
          // Extend the cursor stack when we reach the end of the stack with a
          // new nextCursor. cursorIndex is only moved by handleNewer/handleOlder.
          if (parsed.nextCursor && cursorIndex === cursorStackRef.current.length - 1) {
            setCursorStack((prev) => [...prev, parsed.nextCursor]);
          } else if (!parsed.nextCursor && cursorIndex === cursorStackRef.current.length - 1) {
            // Last page: no new cursor to push.
          }
        } else {
          setPage(parsed.page || page);
        }
        setTotal(parsed.total);

        setExpandedJobId((previous) => {
          if (!parsed.jobs.length) return null;
          if (previous && parsed.jobs.some((job) => job.id === previous)) {
            return previous;
          }
          // Keep a job opened from "Needs your action" open across polls.
          if (previous && previous === pinnedJobIdRef.current) return previous;
          return parsed.jobs[0].id;
        });

        return parsed;
      } catch (err: unknown) {
        // Ignore aborted-request errors — they're intentional.
        if (err instanceof Error && err.name === "AbortError") return null;
        setError(err instanceof Error ? err.message : "Failed to connect to backend");
        if (!keepOnError) {
          setJobs([]);
          setTotal(0);
          setExpandedJobId(null);
        }
        return null;
      }
    },
    [address, page, limit, roleFilter, stateFilter, searchQuery, cursorIndex]
  );

  /** fetchJobs wraps fetchJobsData (#826) and also returns the parsed page. */
  const fetchJobs = useCallback(
    async (background = false): Promise<JobsPage | null> => {
      if (!address) {
        setFetchLoading(false);
        setJobs([]);
        setExpandedJobId(null);
        return null;
      }

      // Background polls refresh in place: no skeleton flash (#1038).
      if (!background) setFetchLoading(true);
      // fetchJobsData assigns this request the next sequence number.
      const expectedRequestId = jobsRequestIdRef.current + 1;
      try {
        return await fetchJobsData(background);
      } finally {
        // Only clear the loading flag if this response is still current.
        if (expectedRequestId === jobsRequestIdRef.current) {
          setFetchLoading(false);
        }
      }
    },
    [address, fetchJobsData]
  );

  const fetchJobDetails = useCallback(
    async (jobId: string, force = false) => {
      if (!address || !jobId) return;
      if (!force && jobDetails[jobId]) return;

      // Abort any in-flight detail request and issue a fresh one.
      detailsAbortRef.current?.abort();
      const controller = new AbortController();
      detailsAbortRef.current = controller;

      detailsRequestIdRef.current += 1;
      const requestId = detailsRequestIdRef.current;
      detailsJobIdRef.current = jobId;

      setDetailsLoading((current) => ({ ...current, [jobId]: true }));

      try {
        const res = await fetch(`${BACKEND_URL}/api/jobs/${encodeURIComponent(jobId)}`, {
          signal: controller.signal,
        });

        // Drop stale responses.
        if (requestId !== detailsRequestIdRef.current) return;

        reportApiResponse(res, "/api/jobs/:contractId");

        // On a non-ok response fall through to the contract fallback below
        // rather than throwing immediately (#895).
        let candidate: Job | null = null;
        let usedFallback = false;

        if (res.ok) {
          const rawPayload: unknown = await res.json();

          if (requestId !== detailsRequestIdRef.current) return;

          const payload = validateResponse(
            JobDetailResponseSchema,
            rawPayload,
            `/api/jobs/${jobId}`
          );
          candidate = normalizeJob(payload.data);

          // If the indexer ledger is stale, prefer fresh contract state (#895).
          // Fetch the RPC tip so we can make a real comparison (#1034).
          if (candidate) {
            const currentLedger = await fetchCurrentLedger({ signal: controller.signal });
            if (isIndexerStale(candidate.latestLedger, currentLedger)) {
              candidate = null;
            }
          }
        }

        if (!candidate) {
          // Backend failed or data is stale — read directly from the contract.
          const contractJob = await fetchJobStateFromContract(jobId, {
            signal: controller.signal,
          });
          if (requestId !== detailsRequestIdRef.current) return;
          if (contractJob) {
            candidate = contractJob;
            usedFallback = true;
          }
        }

        if (candidate) {
          setJobDetails((current) => ({ ...current, [jobId]: candidate as Job }));
          setDetailsError((current) => {
            const next = { ...current };
            delete next[jobId];
            return next;
          });
          setContractFallbackIds((prev) => {
            const next = new Set(prev);
            if (usedFallback) {
              next.add(jobId);
            } else {
              next.delete(jobId);
            }
            return next;
          });
          return;
        }

        throw new Error("Invalid job data received");
      } catch (err) {
        // Ignore intentional aborts.
        if (err instanceof Error && err.name === "AbortError") return;

        const message = err instanceof Error ? err.message : "Failed to load job details";
        setDetailsError((current) => ({ ...current, [jobId]: message }));
      } finally {
        // Clear this job's spinner unless a newer request for the same job
        // is still in flight; a request superseded by another job's fetch
        // must not leave its own spinner stuck.
        if (requestId === detailsRequestIdRef.current || detailsJobIdRef.current !== jobId) {
          setDetailsLoading((current) => ({ ...current, [jobId]: false }));
        }
      }
    },
    [address, jobDetails]
  );

  /**
   * Issue #670/#826: mark a job row as "Updating…" then re-poll the job list
   * with exponential backoff until either the job's update fingerprint
   * (latestLedger / releasedCount / funded) has changed from the
   * pre-action snapshot or 2 minutes have elapsed.
   *
   * Backoff sequence: 2 s → 4 s → 8 s → 15 s → 15 s → … (cap at 15 s).
   *
   * @param jobId - The job to watch.
   * @param preActionFingerprint - Snapshot of the job state taken right
   *   before (or immediately after) the successful transaction. The poll
   *   continues until the refetched list shows a different fingerprint for
   *   this job, meaning the indexer has caught up.
   */
  const startUpdatingPoll = useCallback(
    (jobId: string, preActionFingerprint: string) => {
      // Cancel any in-flight poll for this job.
      updatingPollerRefs.current.get(jobId)?.();

      setUpdatingJobIds((prev) => {
        const next = new Set(prev);
        next.add(jobId);
        return next;
      });

      const MAX_POLL_DURATION_MS = 120_000;
      const BACKOFF_STEPS_MS = [2_000, 4_000, 8_000, 15_000];
      const startedAt = Date.now();
      let stepIndex = 0;
      let timerId: ReturnType<typeof setTimeout> | null = null;
      let cancelled = false;

      const stop = () => {
        cancelled = true;
        if (timerId !== null) clearTimeout(timerId);
        updatingPollerRefs.current.delete(jobId);
        setUpdatingJobIds((prev) => {
          const next = new Set(prev);
          next.delete(jobId);
          return next;
        });
      };

      const scheduleNext = () => {
        if (cancelled) return;
        if (Date.now() - startedAt >= MAX_POLL_DURATION_MS) {
          stop();
          return;
        }
        const delay = BACKOFF_STEPS_MS[Math.min(stepIndex, BACKOFF_STEPS_MS.length - 1)];
        stepIndex += 1;
        timerId = setTimeout(async () => {
          if (cancelled) return;
          try {
            // Issue #826: compare the refetched job fingerprint to the
            // pre-action snapshot; stop only when it changes (or deadline).
            const result = await fetchJobsData();
            const updatedJob = result?.jobs.find((j) => j.id === jobId);
            const newFingerprint = updatedJob ? jobUpdateFingerprint(updatedJob) : null;
            if (newFingerprint !== null && newFingerprint !== preActionFingerprint) {
              stop();
            } else {
              scheduleNext();
            }
          } catch {
            scheduleNext();
          }
        }, delay);
      };

      scheduleNext();
      updatingPollerRefs.current.set(jobId, stop);
    },
    [fetchJobsData]
  );

  useEffect(() => {
    let active = true;

    Promise.resolve().then(() => {
      if (active) {
        void fetchJobs();
      }
    });

    return () => {
      active = false;
    };
  }, [fetchJobs]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const jobId = new URLSearchParams(window.location.search).get("job");
    if (!jobId) return;
    pinnedJobIdRef.current = jobId;
    void Promise.resolve().then(() => {
      setExpandedJobId(jobId);
      setFocusTarget({ jobId, milestoneIndex: null, nonce: Date.now() });
    });
  }, []);

  useEffect(() => {
    if (!expandedJobId) return;
    if (pinnedJobIdRef.current !== expandedJobId) return;
    const detail = jobDetails[expandedJobId];
    if (!detail) return;
    const onPage = jobs.some((j) => j.id === expandedJobId);
    if (!onPage) {
      void Promise.resolve().then(() =>
        setPinnedJob((prev) => (prev?.id === expandedJobId ? prev : detail))
      );
    }
  }, [expandedJobId, jobDetails, jobs]);

  useEffect(() => {
    let active = true;

    Promise.resolve().then(() => {
      if (active && expandedJobId) {
        void fetchJobDetails(expandedJobId);
      }
    });

    return () => {
      active = false;
    };
  }, [expandedJobId, fetchJobDetails]);

  /**
   * Indexed ledger of the expanded job. Acceptance events move it, so this is
   * also the signal to re-read the acceptance state after either party acts.
   */
  const expandedJobLatestLedger = expandedJobId
    ? (jobs.find((job) => job.id === expandedJobId)?.latestLedger ?? null)
    : null;

  useEffect(() => {
    if (!expandedJobId) return;
    const jobId = expandedJobId;
    const controller = new AbortController();

    fetchJobAcceptance(jobId, { signal: controller.signal })
      .then((acceptance) => {
        if (controller.signal.aborted) return;
        setJobAcceptance((current) => ({
          ...current,
          [jobId]: mergeAcceptance(current[jobId], acceptance),
        }));
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        // Keep any bit already read: acceptance never reverses, and a
        // transient read failure must not resurface the accept CTA.
        setJobAcceptance((current) => ({
          ...current,
          [jobId]: mergeAcceptance(current[jobId], null),
        }));
      });

    return () => controller.abort();
  }, [expandedJobId, expandedJobLatestLedger]);

  useEffect(() => {
    if (!address) return;

    const BASE_INTERVAL_MS = 30_000;

    const tick = () => {
      void fetchJobs(true);
      if (expandedJobId) {
        void fetchJobDetails(expandedJobId, true);
      }
    };

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const startInterval = () => {
      if (intervalId !== null) return; // already running
      const delay = BASE_INTERVAL_MS * pollBackoffRef.current;
      intervalId = setInterval(() => {
        // Re-read backoff: if it changed since last tick, restart with new delay.
        const expectedDelay = BASE_INTERVAL_MS * pollBackoffRef.current;
        tick();
        if (intervalId !== null && expectedDelay !== delay) {
          clearInterval(intervalId);
          intervalId = null;
          startInterval();
        }
      }, delay);
    };

    const stopInterval = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopInterval();
      } else {
        // Tab became visible — fetch immediately then restart the interval.
        tick();
        startInterval();
      }
    };

    // Only poll while the tab is visible.
    if (document.visibilityState !== "hidden") {
      startInterval();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      stopInterval();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [address, expandedJobId, fetchJobs, fetchJobDetails]);

  const expandedJob = expandedJobId ? (jobDetails[expandedJobId] ?? null) : null;
  const milestoneList = Array.isArray(expandedJob?.milestones) ? expandedJob.milestones : [];
  /** Acceptance for the open job; `null` until read or when unreadable (#802). */
  const acceptanceForExpandedJob = expandedJob ? (jobAcceptance[expandedJob.id] ?? null) : null;

  // Refetch the activity timeline whenever the job changes: a new ledger in
  // the list summary, or a new funded/milestone state from the detail (#892).
  const expandedSummary = expandedJobId ? jobs.find((job) => job.id === expandedJobId) : undefined;
  const timelineRefreshKey = [
    expandedSummary?.latestLedger ?? expandedJob?.latestLedger ?? "",
    expandedJob?.funded ? 1 : 0,
    milestoneList.map((m) => `${m.status}:${m.releasedAmount ?? ""}`).join(","),
  ].join("|");

  // Reload "Needs your action" when the poll or an action changes any job.
  const needsActionRefreshKey = [
    jobs.map((job) => `${job.id}:${job.latestLedger ?? ""}:${job.releasedCount ?? ""}`).join(","),
    needsActionVersion,
  ].join("|");

  /** Opens the job and milestone a "Needs your action" row points at (#888). */
  const handleNeedsActionSelect = useCallback(
    (job: Job, milestoneIndex: number | null) => {
      const onPage = jobs.some((j) => j.id === job.id);
      pinnedJobIdRef.current = onPage ? null : job.id;
      setPinnedJob(onPage ? null : job);
      // The panel already loaded this job's details; show them straight away.
      setJobDetails((current) => (current[job.id] ? current : { ...current, [job.id]: job }));
      setExpandedJobId(job.id);
      setFocusTarget({ jobId: job.id, milestoneIndex, nonce: Date.now() });
    },
    [jobs]
  );

  /** Expanding or collapsing a row by hand drops any panel pin and highlight. */
  const handleToggleJob = (jobId: string, isExpanded: boolean) => {
    setExpandedJobId(isExpanded ? null : jobId);
    if (pinnedJobIdRef.current && (isExpanded || jobId !== pinnedJobIdRef.current)) {
      pinnedJobIdRef.current = null;
      setPinnedJob(null);
    }
    setFocusTarget(null);
  };

  // Scroll the targeted milestone (or the job) into view once it renders.
  useEffect(() => {
    if (!focusTarget || expandedJob?.id !== focusTarget.jobId) return;
    if (lastFocusNonceRef.current === focusTarget.nonce) return;
    const id =
      focusTarget.milestoneIndex === null
        ? `job-details-${focusTarget.jobId}`
        : `milestone-${focusTarget.jobId}-${focusTarget.milestoneIndex}`;
    const element = document.getElementById(id);
    if (!element) return;
    lastFocusNonceRef.current = focusTarget.nonce;
    element.scrollIntoView?.({ behavior: "smooth", block: "center" });
    element.focus?.({ preventScroll: true });
  }, [focusTarget, expandedJob]);

  const isClient = !!(expandedJob && address === expandedJob.client);
  const isFreelancer = !!(expandedJob && address === expandedJob.freelancer);
  const isArbiter = !!(expandedJob && address === expandedJob.arbiter);
  // A job with no milestones already shows MilestoneCard's own empty state,
  // so the arbiter placeholder only covers "milestones, but none disputed".
  const showArbiterNoDisputes =
    isArbiter && getArbiterJobEmptyState(milestoneList) === "no-disputes";

  // Issue #896: derive the escrow lock state so the banner and disabled
  // buttons can be rendered without hitting the contract again.
  const escrowLock = getEscrowLockState({
    pausedByAdmin: expandedJob?.pausedByAdmin,
    pausedByEmergency: expandedJob?.pausedByEmergency,
    cancelLocked: expandedJob?.cancelLocked,
  });

  // Batch approval (#899): the selection belongs to the expanded job and only
  // ever holds milestones that are still Delivered.
  const offerBatchApproval = isClient && shouldOfferBatchApproval(milestoneList);
  const selectedForBatch =
    offerBatchApproval && batchSelection.jobId === expandedJobId
      ? pruneBatchSelection(batchSelection.indices, milestoneList)
      : [];
  const batchTotal = getBatchApprovalTotal(selectedForBatch, milestoneList);

  const handleBatchSelectChange = useCallback(
    (index: number, selected: boolean) => {
      setBatchSelection((current) => {
        const base = current.jobId === expandedJobId ? current.indices : [];
        return { jobId: expandedJobId, indices: toggleBatchSelection(base, index, selected) };
      });
    },
    [expandedJobId]
  );

  // Arbiter fee (#900): read once per job that has a disputed milestone, so
  // the arbiter and both parties see the split before resolution.
  const expandedJobHasDispute = milestoneList.some((m) => m.status === "Disputed");
  const expandedJobFeeBps =
    expandedJobId && expandedJobId in arbiterFeeBps ? arbiterFeeBps[expandedJobId] : undefined;

  useEffect(() => {
    if (!expandedJobId || !expandedJobHasDispute || expandedJobId in arbiterFeeBps) return;
    let active = true;
    const jobId = expandedJobId;
    void fetchArbiterFeeBps(jobId).then((bps) => {
      if (active) setArbiterFeeBps((current) => ({ ...current, [jobId]: bps }));
    });
    return () => {
      active = false;
    };
  }, [expandedJobId, expandedJobHasDispute, arbiterFeeBps]);

  const [deadlineSnapshot, setDeadlineSnapshot] = useState<{
    job: Job;
    deadlines: Record<number, number | null>;
  } | null>(null);
  const autoReleaseDeadlines =
    deadlineSnapshot && deadlineSnapshot.job === expandedJob
      ? deadlineSnapshot.deadlines
      : expandedJob
        ? getJobAutoReleaseDeadlines(expandedJob)
        : {};

  useEffect(() => {
    if (!expandedJob) return;
    const controller = new AbortController();
    void fetchAllAutoReleaseDeadlines(expandedJob, controller.signal).then((deadlines) => {
      if (!controller.signal.aborted) setDeadlineSnapshot({ job: expandedJob, deadlines });
    });

    return () => controller.abort();
  }, [expandedJob]);

  const executeTx = useCallback(
    async (actionKey: string, method: string, args: { type: string; value: unknown }[]) => {
      if (!address || !expandedJobId) return null;
      // Every action targets the expanded job's own contract: each escrow
      // created through the factory is a separate contract.
      const contractId = expandedJobId;

      // Issue #826: snapshot the job's list state before the action so the
      // updating poll can tell when the indexer has caught up.
      const preActionJob = jobs.find((j) => j.id === contractId);
      const preActionFingerprint = preActionJob
        ? jobUpdateFingerprint(preActionJob)
        : "no-pre-action-snapshot";

      // Stage the action so the global signature-timeout alert can rebuild
      // and re-sign it with a fresh XDR (#676).
      registerPendingAction({ contractId, method, args, sourceAddress: address });

      const txHash = await runContractAction(
        actionKey,
        (onPhase) =>
          submitContractTransaction({
            contractId,
            method,
            args,
            sourceAddress: address,
            signTransaction,
            onPhase,
          }),
        { isPending, setPhase, setError: setActionError, setTxHash }
      );

      if (txHash !== null) {
        // Issue #670: immediately mark the row as "Updating…" so the user
        // knows the action succeeded while the indexer catches up. Issue
        // #826: pass the pre-action fingerprint so the poll only clears the
        // badge once the job state actually changed.
        if (expandedJobId) {
          startUpdatingPoll(expandedJobId, preActionFingerprint);
        }

        // Issue #895: confirm the new state directly from the contract first,
        // so the milestone card reflects reality even when the indexer lags.
        if (expandedJobId) {
          const contractJob = await fetchJobStateFromContract(expandedJobId);
          if (contractJob) {
            setJobDetails((current) => ({ ...current, [expandedJobId]: contractJob }));
            setContractFallbackIds((prev) => {
              const next = new Set(prev);
              next.add(expandedJobId);
              return next;
            });
          }
        }

        await fetchJobs();
        if (expandedJobId) {
          await fetchJobDetails(expandedJobId, true);
        }
        setNeedsActionVersion((version) => version + 1);
      }

      return txHash;
    },
    [
      address,
      signTransaction,
      registerPendingAction,
      isPending,
      setPhase,
      setActionError,
      setTxHash,
      fetchJobs,
      expandedJobId,
      jobs,
      fetchJobDetails,
      startUpdatingPoll,
      setJobDetails,
      setContractFallbackIds,
    ]
  );

  const handlePartialRelease = async (index: number, amount: string) => {
    if (!address || !amount || !expandedJobId) return;

    await executeTx(actionKey(expandedJobId, "partial", index), "approve_partial", [
      { type: "address", value: address },
      { type: "u32", value: index.toString() },
      { type: "i128", value: amount },
    ]);
  };

  const handleClaimAutoRelease = async (index: number) => {
    if (!address || !expandedJobId) return;

    await executeTx(actionKey(expandedJobId, "claim", index), "claim_auto_release", [
      { type: "address", value: address },
      { type: "u32", value: index.toString() },
    ]);
  };

  // Issue #1059: either party can agree to (or withdraw from) a mutual
  // cancellation. The backend doesn't allow these methods yet (#1154); the
  // build-tx call below simply surfaces that rejection through the normal
  // error path until it does.
  const handleCancelEscrow = async () => {
    if (!address || !expandedJobId) return null;
    return executeTx(actionKey(expandedJobId, "cancel_escrow"), "cancel_escrow", [
      { type: "address", value: address },
    ]);
  };

  const handleRevokeCancelApproval = async () => {
    if (!address || !expandedJobId) return null;
    return executeTx(actionKey(expandedJobId, "revoke_cancel_approval"), "revoke_cancel_approval", [
      { type: "address", value: address },
    ]);
  };

  // Issue #1060: only the client can extend a milestone's auto-release
  // deadline. Same not-yet-allowed caveat as #1059 above (backend #1154).
  const handleExtendMilestoneDeadline = async (milestoneIndex: number, extraSeconds: number) => {
    if (!address || !expandedJobId) return null;
    return executeTx(
      actionKey(expandedJobId, "extend_milestone_deadline", milestoneIndex),
      "extend_milestone_deadline",
      [
        { type: "address", value: address },
        { type: "u32", value: milestoneIndex.toString() },
        { type: "u32", value: extraSeconds.toString() },
      ]
    );
  };

  const handleMarkDelivered = (i: number) => {
    setDeliverableMilestoneIndex(i);
    setDeliverableModalOpen(true);
  };

  const handleMarkDeliveredConfirm = async (hash: string, payload: DeliverablePayload) => {
    if (!address || deliverableMilestoneIndex === null || !expandedJobId) return;

    // Store off-chain without delaying the on-chain transaction.
    storeOffChainAttachmentBestEffort(
      expandedJobId,
      deliverableMilestoneIndex,
      payload,
      "deliverable"
    );

    const args: { type: string; value: unknown }[] = [
      { type: "address", value: address },
      { type: "u32", value: deliverableMilestoneIndex.toString() },
    ];

    if (hash && hash.length === 64) {
      args.push({ type: "bytes", value: hash });
      await executeTx(
        actionKey(expandedJobId, "deliver_with_hash", deliverableMilestoneIndex),
        "mark_delivered_with_hash",
        args
      );
    } else {
      await executeTx(
        actionKey(expandedJobId, "deliver", deliverableMilestoneIndex),
        "mark_delivered",
        args
      );
    }

    setDeliverableModalOpen(false);
    setDeliverableMilestoneIndex(null);
  };

  const handleFund = async () => {
    if (!address || !expandedJob) return;

    await executeTx(actionKey(expandedJob.id, "fund"), "fund", [
      { type: "address", value: address },
    ]);
  };

  /** Freelancer accepts the job so `mark_delivered` becomes available (#802). */
  const handleAcceptJob = async () => {
    if (!address || !expandedJobId) return;
    const jobId = expandedJobId;

    const txHash = await executeTx(actionKey(jobId, "accept-job"), "accept_job", [
      { type: "address", value: address },
    ]);

    if (txHash !== null) {
      // Acceptance never moves backwards on-chain: show it immediately while
      // the indexer catches up with the new event.
      setJobAcceptance((current) => ({
        ...current,
        [jobId]: {
          freelancerAccepted: true,
          arbiterAccepted: current[jobId]?.arbiterAccepted ?? false,
        },
      }));
    }
  };

  /** Arbiter accepts the job so delivery and disputes become available (#802). */
  const handleAcceptArbiter = async () => {
    if (!address || !expandedJobId) return;
    const jobId = expandedJobId;

    const txHash = await executeTx(actionKey(jobId, "accept-arbiter"), "accept_arbiter", [
      { type: "address", value: address },
    ]);

    if (txHash !== null) {
      setJobAcceptance((current) => ({
        ...current,
        [jobId]: {
          freelancerAccepted: current[jobId]?.freelancerAccepted ?? false,
          arbiterAccepted: true,
        },
      }));
    }
  };

  /** #822: fund a single milestone (per-milestone funding only). */
  const handleFundMilestone = async (i: number) => {
    if (!address || !expandedJobId) return;

    await executeTx(actionKey(expandedJobId, "fund_milestone", i), "fund_milestone", [
      { type: "address", value: address },
      { type: "u32", value: i.toString() },
    ]);
  };

  const handleApprove = async (i: number) => {
    if (!address || !expandedJobId) return;

    await executeTx(actionKey(expandedJobId, "approve", i), "approve_milestone", [
      { type: "address", value: address },
      { type: "u32", value: i.toString() },
    ]);
  };

  const handleBatchApprove = async () => {
    if (!address || validateBatchSelection(selectedForBatch) !== null) return;

    const txHash = await executeTx(
      BATCH_APPROVE_KEY,
      "approve_milestones",
      buildApproveMilestonesArgs(address, selectedForBatch)
    );
    if (txHash !== null) {
      setBatchModalOpen(false);
      setBatchSelection({ jobId: null, indices: [] });
    }
  };

  const handleSweepExcess = async (token: string) => {
    if (!address) return null;

    return executeTx(`sweep-${token}`, "sweep_excess", buildSweepExcessArgs(address, token));
  };

  // #1061: replace_arbiter is not yet in the backend's build-tx allow-list
  // (#1154), so this will fail with a ValidationError until that lands.
  const handleReplaceArbiter = async (newArbiter: string) => {
    if (!expandedJobId) return null;

    return executeTx(actionKey(expandedJobId, "replace-arbiter"), "replace_arbiter", [
      { type: "address", value: newArbiter },
    ]);
  };

  // #1062: rotate_freelancer is not yet in the backend's build-tx allow-list
  // (#1154), so this will fail with a ValidationError until that lands.
  const handleRotateFreelancer = async (newFreelancer: string) => {
    if (!expandedJobId) return null;

    return executeTx(actionKey(expandedJobId, "rotate-freelancer"), "rotate_freelancer", [
      { type: "address", value: newFreelancer },
    ]);
  };

  // #1063: withdraw/withdraw_to are not yet in the backend's build-tx
  // allow-list (#1154), so these will fail with a ValidationError until that
  // lands.
  const handleWithdraw = async () => {
    if (!address || !expandedJobId) return null;

    return executeTx(actionKey(expandedJobId, "withdraw"), "withdraw", [
      { type: "address", value: address },
    ]);
  };

  const handleWithdrawTo = async (recipient: string) => {
    if (!address || !expandedJobId) return null;

    return executeTx(actionKey(expandedJobId, "withdraw"), "withdraw_to", [
      { type: "address", value: address },
      { type: "address", value: recipient },
    ]);
  };

  const handleDispute = (i: number) => {
    // Issue #828: clear any error left by a previous failed attempt so a
    // re-opened modal doesn't show a stale failure before submitting.
    if (expandedJobId) {
      setActionError(actionKey(expandedJobId, "dispute", i), null);
    }
    setDisputeMilestoneIndex(i);
    setDisputeModalOpen(true);
  };

  const handleDisputeSubmit = async (reason: string) => {
    if (!address || disputeMilestoneIndex === null || !expandedJobId) return;

    // The contract takes a 32-byte hash of the reason, not the text (#590).
    const hash = await hashDisputeReason(reason);
    const txHash = await executeTx(
      actionKey(expandedJobId, "dispute", disputeMilestoneIndex),
      "raise_dispute",
      [
        { type: "address", value: address },
        { type: "u32", value: disputeMilestoneIndex.toString() },
        { type: "bytes", value: hash },
      ]
    );

    // Issue #828: executeTx returns null on failure (wallet rejection,
    // simulation error, backend error) and never rejects — the error lives
    // in the action state. Keep the modal open so the typed reason survives
    // and the submissionError prop stays visible; close only on success.
    if (txHash === null) return;

    setDisputeModalOpen(false);
    setDisputeMilestoneIndex(null);

    // #804: the text never goes anywhere else, on-chain or off — this is
    // the only chance to hand it back to the user.
    if (txHash !== null) {
      setDisputeReasonBackup({ reason, hash });
    }
  };

  const handleResolveDispute = async (index: number, releaseToFreelancer: boolean) => {
    if (!address || !expandedJobId) return;

    // #1095: the contract requires a 32-byte decision_hash commitment.
    const decisionHash = await hashResolutionDecision(expandedJobId, index, releaseToFreelancer);
    await executeTx(actionKey(expandedJobId, "resolve", index), "resolve_dispute", [
      { type: "address", value: address },
      { type: "u32", value: index.toString() },
      { type: "bool", value: releaseToFreelancer },
      { type: "bytes", value: decisionHash },
    ]);
  };

  /** #820: attach evidence to a disputed milestone. */
  const handleAddEvidence = (i: number) => {
    setEvidenceMilestoneIndex(i);
    setEvidenceModalOpen(true);
  };

  const handleEvidenceSubmit = async (
    hash: string,
    payload: {
      title: string;
      description?: string | null;
      fileBase64?: string | null;
      fileType?: string | null;
      fileName?: string | null;
    }
  ) => {
    if (!address || evidenceMilestoneIndex === null || !expandedJobId) return;

    // Store off-chain without delaying the on-chain transaction.
    storeOffChainAttachmentBestEffort(
      expandedJobId,
      evidenceMilestoneIndex,
      {
        hash,
        ...payload,
      },
      "evidence"
    );

    await executeTx(
      actionKey(expandedJobId, "submit_evidence", evidenceMilestoneIndex),
      "submit_evidence",
      [
        { type: "address", value: address },
        { type: "u32", value: evidenceMilestoneIndex.toString() },
        { type: "bytes", value: hash },
      ]
    );

    setEvidenceModalOpen(false);
    setEvidenceMilestoneIndex(null);
  };

  /** #821: open the refund confirm modal for a client refund action. */
  const openRefundConfirm = (
    kind: "withdraw_unaccepted" | "reclaim_overdue",
    index: number | null,
    amountStroops: string
  ) => {
    setRefundAction({ kind, index, amountStroops });
    setRefundConfirmOpen(true);
  };

  const handleRefundConfirm = async () => {
    if (!address || !expandedJobId || !refundAction) return;

    const { kind, index } = refundAction;

    if (kind === "withdraw_unaccepted") {
      await executeTx(actionKey(expandedJobId, "withdraw_unaccepted"), "withdraw_unaccepted", [
        { type: "address", value: address },
      ]);
    } else if (kind === "reclaim_overdue" && index != null) {
      await executeTx(actionKey(expandedJobId, "reclaim_overdue", index), "reclaim_overdue", [
        { type: "address", value: address },
        { type: "u32", value: index.toString() },
      ]);
    }

    setRefundConfirmOpen(false);
    setRefundAction(null);
  };

  /** Resolve the action-state key for the currently open refund, if any. */
  const refundActionKey = useMemo(() => {
    if (!expandedJobId || !refundAction) return null;
    if (refundAction.kind === "withdraw_unaccepted") {
      return actionKey(expandedJobId, "withdraw_unaccepted");
    }
    if (refundAction.kind === "reclaim_overdue" && refundAction.index != null) {
      return actionKey(expandedJobId, "reclaim_overdue", refundAction.index);
    }
    return null;
  }, [expandedJobId, refundAction]);
  const isRefundPending = refundActionKey != null ? isPending(refundActionKey) : false;

  const paginationButtons = useMemo(() => {
    const pages: number[] = [];
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, start + 4);

    for (let p = start; p <= end; p += 1) {
      pages.push(p);
    }

    return pages;
  }, [page, totalPages]);

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
    // Reset cursor when the query changes (#1125).
    if (cursorMode) {
      setCursorStack([null]);
      setCursorIndex(0);
      setNextCursor(null);
    }
  };

  const handleStateFilter = (next: "all" | "open" | "closed") => {
    setStateFilter(next);
    setPage(1);
    // Reset cursor when the state filter changes (#1125).
    if (cursorMode) {
      setCursorStack([null]);
      setCursorIndex(0);
      setNextCursor(null);
    }
  };

  const handlePageSize = (value: string) => {
    const parsed = Number(value);
    if ([5, 10, 25, 50].includes(parsed)) {
      setLimit(parsed);
      getSafeStorage().setItem("dashboard_page_size", String(parsed));
      setPage(1);
      // Reset cursor when page size changes (#1125).
      if (cursorMode) {
        setCursorStack([null]);
        setCursorIndex(0);
        setNextCursor(null);
      }
    }
  };

  const handleNewer = () => {
    if (!nextCursor) return;
    setCursorIndex((prev) => prev + 1);
  };

  const handleOlder = () => {
    if (cursorIndex <= 0) return;
    setCursorIndex((prev) => prev - 1);
  };

  return (
    <div className="min-h-screen bg-surface-page text-text-primary">
      <Navbar />
      <main
        id="main-content"
        tabIndex={-1}
        className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-6 sm:py-12"
      >
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold mb-4 sm:mb-6">Job Dashboard</h1>

        {!address ? (
          <EmptyStateCard
            testId="dashboard-connect-wallet"
            ariaLabel="Connect wallet"
            title="Connect your wallet to view your jobs"
            description="Connect a Stellar wallet to see the escrow jobs you're involved in as a client, freelancer, or arbiter."
            statusTitle
          >
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <button
                type="button"
                onClick={() => void connect()}
                disabled={isConnecting}
                className="px-4 py-2 rounded-lg bg-accent text-sm font-medium text-text-primary transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isConnecting ? "Connecting…" : "Connect wallet"}
              </button>
              <Link
                href="/#how-it-works"
                className="text-sm text-accent-soft hover:text-accent-soft-hover underline-offset-2 hover:underline"
              >
                How it works
              </Link>
            </div>
          </EmptyStateCard>
        ) : (
          <div className="space-y-4 sm:space-y-6">
            {(jobs.length > 0 || pinnedJob) && (
              <NeedsActionPanel
                address={address}
                refreshKey={needsActionRefreshKey}
                onSelect={handleNeedsActionSelect}
              />
            )}

            {address && <ApprovalSpeedSummary address={address} />}

            {address && <WalletActivityPanel address={address} />}

            <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:gap-3">
              <label htmlFor="search-input" className="sr-only">
                Search by contract or job ID
              </label>
              <input
                id="search-input"
                type="text"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by contract/job ID"
                className="w-full bg-surface-card border border-border-subtle rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page hover:border-border-hover"
                aria-label="Search by contract ID"
                aria-describedby="search-help"
              />
              <span id="search-help" className="sr-only">
                Enter a contract or job ID to search for jobs
              </span>
              <button
                type="submit"
                className="w-full sm:w-auto bg-accent hover:bg-accent-hover active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                aria-label="Submit search query"
              >
                Search
              </button>
            </form>

            <div
              className="flex flex-wrap gap-2 sm:gap-3"
              role="group"
              aria-label="Filter jobs by role"
            >
              {roleFilterLabels.map((role) => {
                const active = roleFilter === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => {
                      setRoleFilter(role.id);
                      setPage(1);
                      // Reset cursor when the role filter changes (#1125).
                      if (cursorMode) {
                        setCursorStack([null]);
                        setCursorIndex(0);
                        setNextCursor(null);
                      }
                    }}
                    aria-pressed={active}
                    aria-label={`Filter jobs: ${role.label}`}
                    className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-sm border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page ${
                      active
                        ? "bg-accent border-accent-soft text-text-primary focus-visible:ring-accent-soft"
                        : "bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-hover hover:bg-surface-field active:bg-surface-raised focus-visible:ring-accent-soft"
                    }`}
                  >
                    {role.label}
                  </button>
                );
              })}
            </div>

            <div
              className="flex flex-wrap gap-2 sm:gap-3"
              role="group"
              aria-label="Filter jobs by state"
            >
              {[
                { id: "all", label: "All" },
                { id: "open", label: "Open" },
                { id: "closed", label: "Closed" },
              ].map((state) => {
                const active = stateFilter === state.id;
                return (
                  <button
                    key={state.id}
                    type="button"
                    onClick={() => handleStateFilter(state.id as "all" | "open" | "closed")}
                    aria-pressed={active}
                    aria-label={`Filter jobs: ${state.label} state`}
                    className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-sm border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page ${
                      active
                        ? "bg-accent border-accent-soft text-text-primary focus-visible:ring-accent-soft"
                        : "bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-hover hover:bg-surface-field active:bg-surface-raised focus-visible:ring-accent-soft"
                    }`}
                  >
                    {state.label}
                  </button>
                );
              })}
              <label htmlFor="page-size-select" className="sr-only">
                Page size
              </label>
              <select
                id="page-size-select"
                value={String(limit)}
                onChange={(event) => handlePageSize(event.target.value)}
                aria-label="Jobs per page"
                className="px-2 py-1 sm:py-1.5 rounded-lg border border-border-subtle bg-surface-card text-xs sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page"
              >
                {[5, 10, 25, 50].map((size) => (
                  <option key={size} value={String(size)}>
                    {size} per page
                  </option>
                ))}
              </select>
            </div>
            {error && jobs.length > 0 && (
              <div
                role="alert"
                data-testid="dashboard-refresh-error"
                className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-800 bg-red-950/20 px-4 py-3 text-sm text-red-300"
              >
                <span>Couldn&apos;t refresh your jobs: {error}</span>
                <button
                  type="button"
                  onClick={() => void fetchJobs()}
                  disabled={fetchLoading}
                  className="text-xs underline underline-offset-4 hover:text-red-200 disabled:opacity-50"
                >
                  {fetchLoading ? "Retrying…" : "Retry"}
                </button>
              </div>
            )}
            {fetchLoading && !error ? (
              <LoadingSkeleton />
            ) : error && jobs.length === 0 ? (
              <EmptyStateCard
                testId="dashboard-error-alert"
                ariaLabel="Error loading jobs"
                title="Error loading jobs"
                description={error}
                icon="briefcase"
                className="border-red-800 bg-red-950/20 animate-shake"
                action={
                  <button
                    type="button"
                    onClick={() => void fetchJobs()}
                    disabled={fetchLoading}
                    data-testid="dashboard-retry-button"
                    aria-label="Retry loading jobs"
                    className="bg-accent hover:bg-accent-hover active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {fetchLoading ? "Retrying…" : "Retry"}
                  </button>
                }
              />
            ) : jobs.length === 0 && !pinnedJob ? (
              <EmptyStateCard
                testId="dashboard-empty-state"
                ariaLabel="No jobs"
                title="No jobs found"
                description="You don't have any jobs yet. Connect your wallet to see jobs you're involved in as a client, freelancer, or arbiter. Create one to get started."
                icon="briefcase"
                badges={["Client", "Freelancer", "Arbiter"]}
              />
            ) : displayedJobs.length === 0 ? (
              <EmptyStateCard
                testId="dashboard-filter-empty-state"
                ariaLabel="No matching jobs"
                title="No matching jobs"
                description="No jobs on this page match your search. Try a different contract ID, address, or token symbol."
                icon="briefcase"
              />
            ) : (
              <div className="space-y-3 sm:space-y-5">
                {isFiltering && (
                  <p
                    data-testid="dashboard-filter-hint"
                    className="text-xs text-text-muted"
                    role="status"
                    aria-live="polite"
                  >
                    Filtering this page ({filteredJobs.length} of {jobs.length})
                  </p>
                )}
                <div
                  className="border border-border-strong rounded-lg sm:rounded-xl bg-surface-card overflow-hidden overflow-x-auto"
                  role="region"
                  aria-label="Jobs list"
                >
                  {displayedJobs.map((job) => {
                    const isExpanded = expandedJobId === job.id;
                    const isUpdating = updatingJobIds.has(job.id);
                    const roles = getJobRoles(job, address);
                    const roleBadges = roles.map(roleLabel);
                    const counterparty = getCounterparty(job, roles);
                    const progress = formatMilestoneProgress(job);
                    const activity = formatLatestActivity(job);
                    const label = jobLabels[job.id] ?? getJobLabel(job.id);

                    return (
                      <div
                        key={job.id}
                        data-testid="dashboard-list-item"
                        className="border-b border-border-strong last:border-b-0 animate-slide-in"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleJob(job.id, isExpanded)}
                          className="w-full text-left px-3 sm:px-5 py-3 sm:py-4 hover:bg-surface-field/50 transition-all duration-200 active:scale-[0.99] active:bg-surface-field/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-soft"
                          aria-expanded={isExpanded}
                          aria-label={`Job #${job.id.slice(0, 8)}, ${job.funded ? "Funded" : "Not funded"}, ${isExpanded ? "collapse details" : "expand details"}`}
                          aria-controls={`job-details-${job.id}`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
                            <div className="min-w-0">
                              <p className="font-semibold text-sm sm:text-base truncate">
                                {label || `Job #${job.id.slice(0, 8)}`}
                              </p>
                              <p className="text-xs text-text-muted mt-0.5 sm:mt-1">
                                {job.funded ? "Funded" : "Not funded"}
                              </p>
                              <p
                                className="text-xs text-text-disabled mt-0.5"
                                data-testid="job-row-summary"
                              >
                                {[
                                  counterparty ? `with ${shortAddress(counterparty)}` : null,
                                  progress,
                                  activity,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                              {/* Issue #670: show "Updating…" badge while indexer catches up */}
                              {isUpdating && (
                                <span
                                  data-testid="updating-badge"
                                  className="text-xs px-2 py-0.5 sm:py-1 rounded-full border border-yellow-600 bg-yellow-900/40 text-yellow-300 whitespace-nowrap animate-pulse"
                                  role="status"
                                  aria-live="polite"
                                  aria-label="Updating job status"
                                >
                                  Updating…
                                </span>
                              )}
                              {roleBadges.map((badge) => (
                                <span
                                  key={`${job.id}-${badge}`}
                                  className="text-xs px-2 py-0.5 sm:py-1 rounded-full border border-border-subtle bg-surface-field text-text-secondary whitespace-nowrap"
                                  role="status"
                                  aria-label={`Your role: ${badge}`}
                                >
                                  {badge}
                                </span>
                              ))}
                              <span
                                className="text-xs text-accent-soft-hover whitespace-nowrap"
                                aria-hidden="true"
                              >
                                {isExpanded ? "Collapse" : "Expand"}
                              </span>
                            </div>
                          </div>
                        </button>

                        {isExpanded && (
                          <div
                            data-testid="dashboard-expanded-panel"
                            id={`job-details-${job.id}`}
                            tabIndex={-1}
                            className="px-3 sm:px-5 pb-3 sm:pb-5 space-y-3 sm:space-y-4 border-t border-border-strong/50 animate-fade-in"
                            role="region"
                            aria-label={`Details for job #${job.id.slice(0, 8)}`}
                          >
                            <label className="block mb-3 text-xs text-text-muted">
                              Label (saved on this device)
                              <input
                                type="text"
                                value={label}
                                maxLength={60}
                                placeholder={`Job #${job.id.slice(0, 8)}`}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setJobLabels((prev) => ({ ...prev, [job.id]: value }));
                                  setJobLabel(job.id, value);
                                }}
                                className="mt-1 block w-full rounded border border-border-subtle bg-surface-field px-2 py-1 text-sm text-text-primary"
                              />
                            </label>
                            {detailsLoading[job.id] ? (
                              <LoadingSkeleton />
                            ) : detailsError[job.id] ? (
                              <div className="bg-red-950/40 border border-red-800/60 rounded-lg p-3 sm:p-4 my-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <div>
                                  <p className="text-red-400 font-semibold text-sm">
                                    Failed to load job details
                                  </p>
                                  <p className="text-red-300/80 text-xs mt-0.5">
                                    {detailsError[job.id]}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => fetchJobDetails(job.id, true)}
                                  className="px-3 py-1.5 bg-red-800 hover:bg-red-700 text-white rounded text-xs font-medium transition"
                                >
                                  Retry
                                </button>
                              </div>
                            ) : !expandedJob ? (
                              <p className="text-xs sm:text-sm text-text-muted" role="status">
                                Unable to load job details.
                              </p>
                            ) : (
                              <>
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-text-muted">
                                    Job #{job.id.slice(0, 8)}
                                  </p>
                                  <ShareJobButton contractId={job.id} />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-4 text-xs sm:text-sm">
                                  <div className="bg-surface-field rounded-lg p-2 sm:p-3 min-w-0">
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <p className="text-text-muted text-xs font-semibold">
                                        Client
                                      </p>
                                      <CopyButton
                                        value={expandedJob.client}
                                        label="Client address"
                                      />
                                    </div>
                                    <p
                                      className="font-mono text-xs break-all"
                                      aria-label={`Client address: ${expandedJob.client}`}
                                    >
                                      {expandedJob.client}
                                    </p>
                                  </div>
                                  <div className="bg-surface-field rounded-lg p-2 sm:p-3 min-w-0">
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <p className="text-text-muted text-xs font-semibold">
                                        Freelancer
                                      </p>
                                      <CopyButton
                                        value={expandedJob.freelancer}
                                        label="Freelancer address"
                                      />
                                    </div>
                                    <p
                                      className="font-mono text-xs break-all"
                                      aria-label={`Freelancer address: ${expandedJob.freelancer}`}
                                    >
                                      {expandedJob.freelancer}
                                    </p>
                                  </div>
                                  <div className="bg-surface-field rounded-lg p-2 sm:p-3 min-w-0">
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <p className="text-text-muted text-xs font-semibold">
                                        Arbiter
                                      </p>
                                      <CopyButton
                                        value={expandedJob.arbiter}
                                        label="Arbiter address"
                                      />
                                    </div>
                                    <p
                                      className="font-mono text-xs break-all"
                                      aria-label={`Arbiter address: ${expandedJob.arbiter}`}
                                    >
                                      {expandedJob.arbiter}
                                    </p>
                                  </div>
                                </div>
                                <EmailNotificationsForm contractId={expandedJob.id} />
                                {canFund(expandedJob, isClient) &&
                                  expandedJob.fundingMode !== "PerMilestone" && (
                                    <div className="bg-amber-950/40 border border-amber-600/50 rounded-lg p-3 sm:p-4 mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                      <div>
                                        <p className="text-amber-300 font-semibold text-sm">
                                          Escrow Unfunded
                                        </p>

                                        <p className="text-amber-200/80 text-xs mt-0.5">
                                          Deposit the escrow tokens so the freelancer can begin
                                          delivery.
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={handleFund}
                                        disabled={isPending(actionKey(expandedJob.id, "fund"))}
                                        className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-sm font-semibold transition"
                                      >
                                        {isPending(actionKey(expandedJob.id, "fund"))
                                          ? "Funding..."
                                          : "Fund escrow"}
                                      </button>
                                    </div>
                                  )}
                                <JobAcceptancePanel
                                  acceptance={acceptanceForExpandedJob}
                                  loading={!(expandedJob.id in jobAcceptance)}
                                  isFreelancer={isFreelancer}
                                  isArbiter={isArbiter}
                                  onAcceptJob={handleAcceptJob}
                                  onAcceptArbiter={handleAcceptArbiter}
                                  isAcceptJobPending={isPending(
                                    actionKey(expandedJob.id, "accept-job")
                                  )}
                                  isAcceptArbiterPending={isPending(
                                    actionKey(expandedJob.id, "accept-arbiter")
                                  )}
                                  acceptJobError={
                                    getState(actionKey(expandedJob.id, "accept-job")).error
                                  }
                                  acceptArbiterError={
                                    getState(actionKey(expandedJob.id, "accept-arbiter")).error
                                  }
                                />
                                {contractFallbackIds.has(job.id) && (
                                  <p
                                    data-testid="contract-fallback-banner"
                                    className="text-xs text-amber-300 bg-amber-900/30 border border-amber-700/50 rounded px-3 py-2"
                                    role="status"
                                    aria-live="polite"
                                  >
                                    Live from the contract; history may be delayed.
                                  </p>
                                )}
                                {offerBatchApproval && (
                                  <div
                                    data-testid="batch-approve-bar"
                                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-border-subtle bg-surface-field px-3 py-2"
                                  >
                                    <p className="text-xs text-text-muted" aria-live="polite">
                                      {selectedForBatch.length === 0
                                        ? `Select delivered milestones to approve them in one transaction (up to ${MAX_BATCH_APPROVALS}).`
                                        : `${selectedForBatch.length} selected`}
                                    </p>
                                    <button
                                      type="button"
                                      data-testid="batch-approve-button"
                                      onClick={() => setBatchModalOpen(true)}
                                      disabled={
                                        selectedForBatch.length === 0 ||
                                        isPending(BATCH_APPROVE_KEY) ||
                                        escrowLock.actionsDisabled
                                      }
                                      title={
                                        escrowLock.actionsDisabled ? escrowLock.tooltip : undefined
                                      }
                                      className="text-xs px-3 py-1.5 rounded-lg bg-success text-surface-page font-medium hover:bg-success/80 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-success-soft disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                      {isPending(BATCH_APPROVE_KEY)
                                        ? "Approving…"
                                        : `Approve selected${selectedForBatch.length > 0 ? ` (${selectedForBatch.length})` : ""}`}
                                    </button>
                                  </div>
                                )}
                                <div
                                  className="space-y-3 sm:space-y-4"
                                  role="region"
                                  aria-label="Milestones"
                                >
                                  {/* Issue #896: banner when escrow is paused or cancel-locked */}
                                  <EscrowLockBanner
                                    kind={escrowLock.kind}
                                    message={escrowLock.message}
                                  />
                                  {showArbiterNoDisputes && (
                                    <ArbiterPanelPlaceholder variant="no-disputes" />
                                  )}
                                  {milestoneList.length > 0 ? (
                                    milestoneList.map((m) => (
                                      <div
                                        key={`${expandedJob.id}-${m.index}`}
                                        id={`milestone-${expandedJob.id}-${m.index}`}
                                        tabIndex={-1}
                                        data-testid="milestone-focus-target"
                                        data-focused={
                                          focusTarget?.jobId === expandedJob.id &&
                                          focusTarget.milestoneIndex === m.index
                                            ? "true"
                                            : undefined
                                        }
                                        className={
                                          focusTarget?.jobId === expandedJob.id &&
                                          focusTarget.milestoneIndex === m.index
                                            ? "rounded-lg ring-2 ring-accent-soft ring-offset-2 ring-offset-surface-page focus:outline-none"
                                            : "focus:outline-none"
                                        }
                                      >
                                        <MilestoneCard
                                          milestone={m}
                                          isClient={isClient}
                                          isFreelancer={isFreelancer}
                                          isArbiter={isArbiter}
                                          amountDecimals={expandedJob.tokenDecimals ?? 7}
                                          amountSymbol={expandedJob.tokenSymbol ?? "XLM"}
                                          freelancerAddress={expandedJob.freelancer}
                                          resolveDisputeState={getState(
                                            actionKey(expandedJob.id, "resolve", m.index)
                                          )}
                                          isResolveDisputePending={isPending(
                                            actionKey(expandedJob.id, "resolve", m.index)
                                          )}
                                          onResolveDispute={handleResolveDispute}
                                          partialReleaseState={getState(
                                            actionKey(expandedJob.id, "partial", m.index)
                                          )}
                                          claimAutoReleaseState={getState(
                                            actionKey(expandedJob.id, "claim", m.index)
                                          )}
                                          isPartialReleasePending={isPending(
                                            actionKey(expandedJob.id, "partial", m.index)
                                          )}
                                          isClaimAutoReleasePending={isPending(
                                            actionKey(expandedJob.id, "claim", m.index)
                                          )}
                                          autoReleaseDeadline={
                                            autoReleaseDeadlines[m.index] ?? null
                                          }
                                          onPartialRelease={handlePartialRelease}
                                          onClaimAutoRelease={handleClaimAutoRelease}
                                          onMarkDelivered={handleMarkDelivered}
                                          onApprove={handleApprove}
                                          onDispute={handleDispute}
                                          onFundMilestone={handleFundMilestone}
                                          onAddEvidence={handleAddEvidence}
                                          contractId={expandedJob.id}
                                          currentAddress={address}
                                          fundingMode={expandedJob.fundingMode ?? null}
                                          isFundMilestonePending={isPending(
                                            actionKey(expandedJobId, "fund_milestone", m.index)
                                          )}
                                          escrowLocked={escrowLock.actionsDisabled}
                                          lockTooltip={escrowLock.tooltip}
                                          arbiterFeeBps={
                                            expandedJobHasDispute
                                              ? (expandedJobFeeBps ?? null)
                                              : undefined
                                          }
                                          isArbiterFeeLoading={
                                            expandedJobHasDispute && expandedJobFeeBps === undefined
                                          }
                                          selectable={offerBatchApproval}
                                          selected={selectedForBatch.includes(m.index)}
                                          onSelectChange={handleBatchSelectChange}
                                          acceptancePending={
                                            acceptanceForExpandedJob !== null &&
                                            !isJobAccepted(acceptanceForExpandedJob)
                                          }
                                          acceptanceMessage={acceptanceBlockedMessage(
                                            acceptanceForExpandedJob
                                          )}
                                        />
                                      </div>
                                    ))
                                  ) : (
                                    <MilestoneCard
                                      milestone={null}
                                      isClient={isClient}
                                      isFreelancer={isFreelancer}
                                      partialReleaseState={getState("empty")}
                                      claimAutoReleaseState={getState("empty")}
                                      isPartialReleasePending={false}
                                      isClaimAutoReleasePending={false}
                                    />
                                  )}
                                </div>

                                {isClient && (
                                  <RecoverExcessFunds
                                    contractId={expandedJob.id}
                                    clientAddress={address}
                                    jobToken={expandedJob.token ?? null}
                                    jobTokenSymbol={expandedJob.tokenSymbol ?? "XLM"}
                                    jobTokenDecimals={expandedJob.tokenDecimals ?? 7}
                                    onSweep={handleSweepExcess}
                                    getSweepState={(token) => getState(`sweep-${token}`)}
                                    isSweepPending={(token) => isPending(`sweep-${token}`)}
                                  />
                                )}

                                {/* #1061 */}
                                <ReplaceArbiterPanel
                                  currentArbiter={expandedJob.arbiter}
                                  isClient={isClient}
                                  onReplace={handleReplaceArbiter}
                                  isReplacePending={isPending(
                                    actionKey(expandedJob.id, "replace-arbiter")
                                  )}
                                  replaceState={getState(
                                    actionKey(expandedJob.id, "replace-arbiter")
                                  )}
                                />

                                {/* #1062 */}
                                <RotateFreelancerPanel
                                  currentFreelancer={expandedJob.freelancer}
                                  isClient={isClient}
                                  onRotate={handleRotateFreelancer}
                                  isRotatePending={isPending(
                                    actionKey(expandedJob.id, "rotate-freelancer")
                                  )}
                                  rotateState={getState(
                                    actionKey(expandedJob.id, "rotate-freelancer")
                                  )}
                                />

                                {/* #1063 */}
                                <WithdrawToPanel
                                  isFreelancer={isFreelancer}
                                  onWithdraw={handleWithdraw}
                                  onWithdrawTo={handleWithdrawTo}
                                  isWithdrawPending={isPending(
                                    actionKey(expandedJob.id, "withdraw")
                                  )}
                                  withdrawState={getState(actionKey(expandedJob.id, "withdraw"))}
                                />

                                <JobActivityTimeline
                                  key={expandedJob.id}
                                  contractId={expandedJob.id}
                                  refreshKey={timelineRefreshKey}
                                />
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {cursorMode ? (
                  <nav
                    className="flex flex-col xs:flex-row items-center justify-between gap-3 overflow-x-auto"
                    aria-label="Pagination navigation"
                  >
                    <button
                      type="button"
                      onClick={handleOlder}
                      disabled={cursorIndex <= 0}
                      className="w-full xs:w-auto px-3 py-2 rounded-lg border border-border-subtle bg-surface-card text-xs sm:text-sm transition-all duration-200 hover:bg-surface-field hover:border-border-hover active:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-surface-card disabled:hover:border-border-subtle"
                      aria-label={`Older jobs, current page is ${cursorIndex + 1} of ${totalPages}`}
                    >
                      Older
                    </button>

                    <div
                      className="flex items-center gap-1 sm:gap-2 overflow-x-auto"
                      aria-label="Page indicator"
                      role="group"
                    >
                      <span className="text-xs sm:text-sm text-text-muted">
                        Page {cursorIndex + 1} of {totalPages}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleNewer}
                      disabled={!nextCursor}
                      className="w-full xs:w-auto px-3 py-2 rounded-lg border border-border-subtle bg-surface-card text-xs sm:text-sm transition-all duration-200 hover:bg-surface-field hover:border-border-hover active:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-surface-card disabled:hover:border-border-subtle"
                      aria-label={`Newer jobs, current page is ${cursorIndex + 1} of ${totalPages}`}
                    >
                      Newer
                    </button>
                  </nav>
                ) : (
                  <nav
                    className="flex flex-col xs:flex-row items-center justify-between gap-3 overflow-x-auto"
                    aria-label="Pagination navigation"
                  >
                    <button
                      type="button"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page <= 1}
                      className="w-full xs:w-auto px-3 py-2 rounded-lg border border-border-subtle bg-surface-card text-xs sm:text-sm transition-all duration-200 hover:bg-surface-field hover:border-border-hover active:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-surface-card disabled:hover:border-border-subtle"
                      aria-label={`Previous page, current page is ${page} of ${totalPages}`}
                    >
                      Previous
                    </button>

                    <div
                      className="flex items-center gap-1 sm:gap-2 overflow-x-auto"
                      aria-label="Pagination buttons"
                      role="group"
                    >
                      {paginationButtons.map((value) => {
                        const active = value === page;
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setPage(value)}
                            aria-current={active ? "page" : undefined}
                            aria-label={
                              active ? `Current page, page ${value}` : `Go to page ${value}`
                            }
                            className={`h-8 min-w-8 px-1.5 sm:px-2 rounded-md text-xs sm:text-sm border whitespace-nowrap transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page ${
                              active
                                ? "bg-accent border-accent-soft text-text-primary focus-visible:ring-accent-soft"
                                : "bg-surface-card border-border-subtle text-text-secondary hover:bg-surface-field hover:border-border-hover active:bg-surface-raised focus-visible:ring-accent-soft"
                            }`}
                          >
                            {value}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page >= totalPages}
                      className="w-full xs:w-auto px-3 py-2 rounded-lg border border-border-subtle bg-surface-card text-xs sm:text-sm transition-all duration-200 hover:bg-surface-field hover:border-border-hover active:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-surface-card disabled:hover:border-border-subtle"
                      aria-label={`Next page, current page is ${page} of ${totalPages}`}
                    >
                      Next
                    </button>
                  </nav>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Batch approval confirmation (#899) */}
      {batchModalOpen && expandedJob && (
        <BatchApproveModal
          isOpen
          onClose={() => setBatchModalOpen(false)}
          onConfirm={() => void handleBatchApprove()}
          milestones={milestoneList.filter((m) => selectedForBatch.includes(m.index))}
          totalStroops={(batchTotal ?? BigInt(0)).toString()}
          decimals={expandedJob.tokenDecimals ?? 7}
          symbol={expandedJob.tokenSymbol ?? "XLM"}
          recipientAddress={expandedJob.freelancer}
          isConfirming={isPending(BATCH_APPROVE_KEY)}
          errorMessage={getState(BATCH_APPROVE_KEY).error}
        />
      )}

      {/* Dispute Raise Modal */}
      {disputeMilestoneIndex !== null && (
        <DisputeRaiseModal
          isOpen={disputeModalOpen}
          onClose={() => {
            setDisputeModalOpen(false);
            setDisputeMilestoneIndex(null);
          }}
          onSubmit={handleDisputeSubmit}
          milestoneIndex={disputeMilestoneIndex}
          isLoading={
            expandedJobId
              ? isPending(actionKey(expandedJobId, "dispute", disputeMilestoneIndex))
              : false
          }
          submissionError={
            expandedJobId
              ? getState(actionKey(expandedJobId, "dispute", disputeMilestoneIndex))?.error
              : undefined
          }
        />
      )}

      {disputeReasonBackup && (
        <DisputeReasonBackupPanel
          reason={disputeReasonBackup.reason}
          hash={disputeReasonBackup.hash}
          onDismiss={() => setDisputeReasonBackup(null)}
        />
      )}

      {/* #821: Client refund panel (withdraw unaccepted / reclaim overdue). */}
      {isClient && expandedJob && (
        <RefundPanel
          job={expandedJob}
          address={address}
          isClient={isClient}
          onRefund={openRefundConfirm}
          isRefundPending={
            expandedJobId && refundActionKey != null ? isPending(refundActionKey) : false
          }
          refundError={
            expandedJobId && refundActionKey != null ? getState(refundActionKey)?.error : undefined
          }
        />
      )}

      {/* #1059: mutual cancellation (agree / withdraw agreement). */}
      {expandedJob && (
        <CancelEscrowPanel
          isClient={isClient}
          isFreelancer={isFreelancer}
          lockKind={escrowLock.kind}
          onCancel={handleCancelEscrow}
          onRevoke={handleRevokeCancelApproval}
          cancelState={
            expandedJobId ? getState(actionKey(expandedJobId, "cancel_escrow")) : getState("empty")
          }
          revokeState={
            expandedJobId
              ? getState(actionKey(expandedJobId, "revoke_cancel_approval"))
              : getState("empty")
          }
          isCancelPending={
            expandedJobId ? isPending(actionKey(expandedJobId, "cancel_escrow")) : false
          }
          isRevokePending={
            expandedJobId ? isPending(actionKey(expandedJobId, "revoke_cancel_approval")) : false
          }
        />
      )}

      {/* #1060: client-only milestone deadline extension. */}
      {expandedJob && (
        <ExtendMilestoneDeadlinePanel
          milestones={milestoneList}
          isClient={isClient}
          onExtend={handleExtendMilestoneDeadline}
          getExtendState={(index) =>
            expandedJobId
              ? getState(actionKey(expandedJobId, "extend_milestone_deadline", index))
              : getState("empty")
          }
          isExtendPending={(index) =>
            expandedJobId
              ? isPending(actionKey(expandedJobId, "extend_milestone_deadline", index))
              : false
          }
        />
      )}

      {/* #823: Deliverable attach modal for "Mark delivered". */}
      {deliverableMilestoneIndex !== null && (
        <DeliverableAttachModal
          isOpen={deliverableModalOpen}
          onClose={() => {
            setDeliverableModalOpen(false);
            setDeliverableMilestoneIndex(null);
          }}
          onConfirm={handleMarkDeliveredConfirm}
          milestoneIndex={deliverableMilestoneIndex}
          isConfirming={
            expandedJobId
              ? isPending(actionKey(expandedJobId, "deliver_with_hash", deliverableMilestoneIndex))
              : false
          }
          errorMessage={
            expandedJobId
              ? getState(actionKey(expandedJobId, "deliver_with_hash", deliverableMilestoneIndex))
                  ?.error
              : undefined
          }
        />
      )}

      {/* #820: Add evidence modal for a disputed milestone. */}
      {evidenceMilestoneIndex !== null && (
        <AddEvidenceModal
          isOpen={evidenceModalOpen}
          onClose={() => {
            setEvidenceModalOpen(false);
            setEvidenceMilestoneIndex(null);
          }}
          onConfirm={handleEvidenceSubmit}
          milestoneIndex={evidenceMilestoneIndex}
          isConfirming={
            expandedJobId
              ? isPending(actionKey(expandedJobId, "submit_evidence", evidenceMilestoneIndex))
              : false
          }
          errorMessage={
            expandedJobId
              ? getState(actionKey(expandedJobId, "submit_evidence", evidenceMilestoneIndex))?.error
              : undefined
          }
        />
      )}

      {/* #821: Refund confirm modal. */}
      {refundConfirmOpen && refundAction && expandedJob && (
        <RefundConfirmModal
          isOpen={refundConfirmOpen}
          onClose={() => {
            setRefundConfirmOpen(false);
            setRefundAction(null);
          }}
          onConfirm={handleRefundConfirm}
          action={refundAction.kind}
          amountStroops={refundAction.amountStroops}
          decimals={expandedJob.tokenDecimals ?? 7}
          symbol={expandedJob.tokenSymbol ?? "XLM"}
          isConfirming={isRefundPending}
        />
      )}
    </div>
  );
}
