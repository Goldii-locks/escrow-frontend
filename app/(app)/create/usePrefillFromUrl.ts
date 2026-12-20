"use client";

/**
 * Prefills the create form from URL parameters (#1121).
 *
 * Reads `freelancer`, `token`, `amounts` (comma-separated) and `days` from
 * the query string exactly once, on mount, and applies the valid values
 * through the form's existing handlers. Invalid or oversized values are
 * ignored and reported back as notices for the page to show. Nothing is
 * submitted and no wallet is prompted: this only fills fields, and the
 * client's own address is never taken from the URL.
 *
 * `useCreateJobForm` is deliberately not edited — this hook lives beside it
 * so the URL-prefill, template (#1116) and arbiter (#1111) work do not
 * collide.
 */
import { useEffect, useRef, useState } from "react";
import { validateMilestoneAmount } from "@/app/lib/milestone_amount_validation";
import type { CreateJobForm } from "./useCreateJobForm";
import { validateAccountAddress, validateDeadline, validateTokenAddress } from "./validation";

/** At most this many milestone amounts are taken from the URL (#1121). */
export const MAX_PREFILL_MILESTONES = 20;

/** A query value longer than this is dropped whole rather than parsed. */
const MAX_PARAM_LENGTH = 1024;
/** One amount longer than this cannot be a real milestone amount. */
const MAX_AMOUNT_LENGTH = 32;

export interface PrefillParams {
  freelancer?: string;
  token?: string;
  amounts: string[];
  days?: string;
  /** Human-readable notes about every value that was ignored or cut. */
  notices: string[];
}

/**
 * Parses and validates the prefill parameters out of a query string. Pure:
 * the hook below is the only part that touches the browser or the form.
 */
export function parsePrefillParams(search: string): PrefillParams {
  const notices: string[] = [];
  const result: PrefillParams = { amounts: [], notices };
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);

  const freelancer = params.get("freelancer")?.trim() ?? "";
  if (freelancer) {
    if (freelancer.length > MAX_PARAM_LENGTH) {
      notices.push("Ignored an oversized freelancer address in the link.");
    } else if (validateAccountAddress(freelancer)) {
      notices.push(`Ignored invalid freelancer address "${freelancer}" from the link.`);
    } else {
      result.freelancer = freelancer;
    }
  }

  const token = params.get("token")?.trim() ?? "";
  if (token) {
    if (token.length > MAX_PARAM_LENGTH) {
      notices.push("Ignored an oversized token address in the link.");
    } else if (validateTokenAddress(token)) {
      notices.push(`Ignored invalid token address "${token}" from the link.`);
    } else {
      result.token = token;
    }
  }

  const amountsRaw = params.get("amounts") ?? "";
  if (amountsRaw.trim()) {
    if (amountsRaw.length > MAX_PARAM_LENGTH) {
      notices.push("Ignored oversized milestone amounts in the link.");
    } else {
      const entries = amountsRaw.split(",").map((entry) => entry.trim());
      const kept = entries.slice(0, MAX_PREFILL_MILESTONES);
      if (entries.length > MAX_PREFILL_MILESTONES) {
        notices.push(
          `Link contained ${entries.length} milestone amounts — only the first ${MAX_PREFILL_MILESTONES} were used.`
        );
      }
      for (const entry of kept) {
        if (!entry || entry.length > MAX_AMOUNT_LENGTH || validateMilestoneAmount(entry) !== null) {
          notices.push(`Ignored invalid milestone amount "${entry}" from the link.`);
        } else {
          result.amounts.push(entry);
        }
      }
    }
  }

  const days = params.get("days")?.trim() ?? "";
  if (days) {
    if (days.length > MAX_PARAM_LENGTH || validateDeadline(days) !== null) {
      notices.push(`Ignored invalid days value "${days}" from the link.`);
    } else {
      result.days = days;
    }
  }

  return result;
}

/**
 * Applies the URL parameters to `form` once on mount and returns the list of
 * notices about anything that was ignored. The ref guard keeps a StrictMode
 * double-effect (or a rerender) from applying amounts twice.
 */
export function usePrefillFromUrl(form: CreateJobForm): string[] {
  const [notices, setNotices] = useState<string[]>([]);
  const applied = useRef(false);
  const { details, scope } = form;

  useEffect(() => {
    if (applied.current) return;
    applied.current = true;

    const parsed = parsePrefillParams(window.location.search);
    if (parsed.freelancer) details.changeFreelancer(parsed.freelancer);
    if (parsed.token) details.changeToken(parsed.token);
    if (parsed.days) details.changeDeadline(parsed.days);
    parsed.amounts.forEach((amount, index) => {
      if (index === 0) {
        scope.updateMilestone(0, amount);
      } else {
        scope.addMilestone();
        scope.updateMilestone(index, amount);
      }
    });
    // One-time read of window.location (unavailable during static export render).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (parsed.notices.length > 0) setNotices(parsed.notices);
    // `details`/`scope` are fresh objects on every form render, so this
    // effect re-runs often — the ref guard above keeps it applying once.
  }, [details, scope]);

  return notices;
}
