/**
 * contract_pause_switch — Pure helpers backing the emergency freeze toggle
 * (`app/components/ContractPauseSwitch.tsx`).
 *
 * Owns the grid sizing constraints that align the freeze status readouts on
 * larger screens (Issue #478) and the mock-backed state bindings that let the
 * toggle render in a test environment with no backend (Issue #479). Keeping
 * the breakpoints and class strings here (rather than inline in JSX) lets the
 * layout be asserted directly in tests without mounting at a real viewport
 * size.
 *
 * Mirrors the conventions established by `app/lib/dispute_raise_modal.ts` and
 * `app/lib/arbiter_action_panel.ts`.
 */

import { BACKEND_URL, CONTRACT_ID } from "@/app/lib/transactions";
import type { ToastType } from "@/app/context/ToastContext";

const LOG_PREFIX = "[contract_pause_switch]";

// =============================================================
// Responsive viewport classification (#478)
// =============================================================

export type ContractPauseViewport = "mobile" | "tablet" | "desktop";

/**
 * Minimum width (px) at which the freeze status readouts sit two-up instead of
 * stacking. Matches Tailwind's `sm` breakpoint.
 */
export const CONTRACT_PAUSE_TABLET_MIN_WIDTH = 640;

/**
 * Minimum width (px) at which the readouts settle into a single aligned row of
 * three. Matches Tailwind's `lg` breakpoint.
 */
export const CONTRACT_PAUSE_DESKTOP_MIN_WIDTH = 1024;

/**
 * Maps a viewport width in pixels onto a layout bucket.
 *
 * Non-finite or negative widths fall back to `"mobile"`: the narrowest layout
 * is the safe default, since it never overflows a wider screen.
 */
export function classifyContractPauseViewport(width: number): ContractPauseViewport {
  if (typeof width !== "number" || !Number.isFinite(width) || width < 0) {
    return "mobile";
  }
  if (width >= CONTRACT_PAUSE_DESKTOP_MIN_WIDTH) return "desktop";
  if (width >= CONTRACT_PAUSE_TABLET_MIN_WIDTH) return "tablet";
  return "mobile";
}

/** Structural layout decisions derived from the active viewport. */
export interface ContractPauseGridLayout {
  viewport: ContractPauseViewport;
  /** Number of columns used by the freeze status grid. */
  statusColumns: number;
  /**
   * Cross-axis alignment for the status cells. Mobile keeps `"start"` so a tall
   * cell does not stretch its neighbours; from `sm:` upward the readouts are
   * uniform enough to `"stretch"` and sit on one baseline row.
   */
  align: "start" | "stretch";
  /** `true` when the freeze toggle spans the full panel width. */
  fullWidthToggle: boolean;
  /** `true` when the toggle stops stretching and hugs its own label. */
  inlineToggle: boolean;
  /** Tailwind max-width cap applied to the panel. */
  maxWidthClass: string;
}

/**
 * Resolves the grid sizing constraints for a viewport bucket.
 *
 * Mobile stacks the readouts in one column with a full-width toggle; tablet
 * pairs the readouts two-up and still keeps the toggle full width so it stays
 * a comfortable tap target; desktop lines up all three readouts on a single
 * row and lets the toggle shrink to its content, which is what stops the
 * control wrapping out of bounds on wide screens.
 */
export function getContractPauseGridLayout(
  viewport: ContractPauseViewport
): ContractPauseGridLayout {
  switch (viewport) {
    case "desktop":
      return {
        viewport: "desktop",
        statusColumns: 3,
        align: "stretch",
        fullWidthToggle: false,
        inlineToggle: true,
        maxWidthClass: "max-w-4xl",
      };
    case "tablet":
      return {
        viewport: "tablet",
        statusColumns: 2,
        align: "stretch",
        fullWidthToggle: true,
        inlineToggle: false,
        maxWidthClass: "max-w-2xl",
      };
    case "mobile":
    default:
      return {
        viewport: "mobile",
        statusColumns: 1,
        align: "start",
        fullWidthToggle: true,
        inlineToggle: false,
        maxWidthClass: "max-w-full",
      };
  }
}

/**
 * Resolves the grid sizing constraints for a raw pixel width.
 *
 * Convenience wrapper so callers that already track a viewport width do not
 * have to classify it first.
 */
export function getContractPauseGridLayoutForWidth(width: number): ContractPauseGridLayout {
  return getContractPauseGridLayout(classifyContractPauseViewport(width));
}

// =============================================================
// Grid sizing class strings (#478)
// =============================================================

/**
 * Class strings for the emergency freeze panel.
 *
 * Every readout cell carries `min-w-0` and breaks long words, so a Stellar
 * address or a long freeze reason can never push a grid track past the panel's
 * `max-w-*` cap and wrap the control out of bounds. The column counts step
 * 1 → 2 → 3 with the viewport, so the row only fills out once the screen is
 * actually wide enough to hold it.
 */
export const CONTRACT_PAUSE_GRID_CLASSES = {
  /** Panel shell — capped width, so the row can never outgrow the viewport. */
  panel:
    "w-full max-w-full rounded-xl border border-border-subtle bg-surface-card p-4 " +
    "sm:p-5 lg:p-6",

  /** Panel header row — title and description stack on narrow screens. */
  header: "mb-4 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4",

  /** Panel title. */
  title: "text-sm font-semibold text-text-primary sm:text-base",

  /** Panel description. */
  description: "text-xs text-text-secondary",

  /**
   * Status grid — one column on mobile, two from `sm:`, three from `lg:`.
   * `items-start` keeps a tall cell from stretching its neighbours on mobile;
   * `sm:items-stretch` lines the desktop row up on a single baseline.
   */
  statusGrid:
    "grid grid-cols-1 items-start gap-3 sm:grid-cols-2 sm:items-stretch sm:gap-4 " +
    "lg:grid-cols-3 lg:gap-6",

  /**
   * A single readout cell. `min-w-0` lets the track shrink below its content
   * so `break-words` can engage, which is what keeps long contract addresses
   * inside the grid instead of overflowing it.
   */
  statusCell: "min-w-0 rounded-lg bg-surface-field px-3 py-2.5",

  /** Readout label. */
  statusLabel: "block text-[11px] font-medium uppercase tracking-wide text-text-secondary",

  /** Readout value — wraps instead of overflowing the cell. */
  statusValue: "mt-1 block min-w-0 break-words text-sm text-text-primary",

  /** Toggle row — stacked full-width on mobile, inline from `sm:`. */
  toggleRow:
    "mt-4 flex flex-col gap-3 border-t border-border-subtle pt-4 " +
    "sm:flex-row sm:items-center sm:justify-between sm:gap-4",

  /** Toggle caption stack. */
  toggleCaption: "min-w-0",

  /** Toggle caption heading. */
  toggleCaptionTitle: "text-sm font-medium text-text-primary",

  /** Toggle caption body — explains the blast radius of a freeze. */
  toggleCaptionBody: "mt-0.5 text-xs text-text-secondary",

  /**
   * The freeze toggle itself. Full width on mobile so it stays a 44px tap
   * target; `sm:w-auto` hands it back to the content so it cannot be stretched
   * past the capped panel on wider screens.
   */
  toggle: "w-full min-h-[44px] sm:w-auto sm:min-w-[180px] sm:px-5",

  /** Loading placeholder block shown while the freeze state resolves. */
  loadingCell: "h-14 animate-pulse rounded-lg bg-surface-field",
} as const;

// =============================================================
// Input sanitization
// =============================================================

/** Matches HTML/script tags and javascript: URL payloads. */
const CODE_TAG_PATTERN = /<[^>]*>?|[<>]|javascript:/i;

/** True when a value contains markup that could carry an injected payload. */
export function containsCodeTags(value: string): boolean {
  return CODE_TAG_PATTERN.test(value);
}

/**
 * Strips tags and trims a free-text field from the backend.
 * Returns an empty string when the value contains a script payload so the
 * readout collapses to the "—" fallback rather than rendering injected markup.
 */
export function sanitizePauseField(value: string): string {
  if (containsCodeTags(value)) return "";
  return value.trim();
}

// =============================================================
// Status badges
// =============================================================

export type ContractPauseStatus = "frozen" | "active" | "pending";

export interface ContractPauseBadge {
  status: ContractPauseStatus;
  label: string;
  /** Leading marker so state is not conveyed by colour alone. */
  icon: string;
  className: string;
}

const PAUSE_BADGE_BASE =
  "inline-flex items-center gap-1 shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium";

export const CONTRACT_PAUSE_BADGES: Record<ContractPauseStatus, ContractPauseBadge> = {
  frozen: {
    status: "frozen",
    label: "Frozen",
    icon: "■",
    className: `${PAUSE_BADGE_BASE} border-red-700 bg-red-950/40 text-red-400`,
  },
  active: {
    status: "active",
    label: "Active",
    icon: "●",
    className: `${PAUSE_BADGE_BASE} border-green-700 bg-green-950/40 text-green-400`,
  },
  pending: {
    status: "pending",
    label: "Pending",
    icon: "…",
    className: `${PAUSE_BADGE_BASE} border-amber-700 bg-amber-950/40 text-amber-400`,
  },
};

/** Returns the badge that matches the current freeze state. */
export function getContractPauseBadge(paused: boolean, isPending: boolean): ContractPauseBadge {
  if (isPending) return CONTRACT_PAUSE_BADGES.pending;
  return paused ? CONTRACT_PAUSE_BADGES.frozen : CONTRACT_PAUSE_BADGES.active;
}

// =============================================================
// Mock integration bindings (#479)
// =============================================================

/** Lifecycle of the escrow contract's emergency freeze. */
export type ContractPausePhase = "active" | "frozen" | "unfreezing";

/** Snapshot of the contract's emergency freeze state. */
export interface ContractPauseState {
  contractId: string;
  paused: boolean;
  /** ISO timestamp of the last freeze or unfreeze transition. Optional: absent when read directly from the contract query. */
  updatedAt?: string;
  /** Stellar address that performed the last transition. Optional: absent when read directly from the contract query. */
  updatedBy?: string;
  /** Human-readable note explaining the last transition. Optional: absent when read directly from the contract query. */
  reason?: string;
}

/** One entry in the freeze transition log. */
export interface ContractPauseTransition {
  id: string;
  at: string;
  by: string;
  to: "frozen" | "active";
  reason: string;
}

/** Narrows an unknown value to a {@link ContractPauseState}. */
export function isContractPauseState(value: unknown): value is ContractPauseState {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.contractId === "string" &&
    typeof candidate.paused === "boolean"
  );
}

/**
 * Resolves the label shown for the current freeze state.
 *
 * Split out of the component so the wording is assertable without mounting.
 */
export function getContractPausePhaseLabel(paused: boolean): string {
  return paused ? "Frozen" : "Active";
}

/**
 * Maps a resolved pause snapshot onto the readouts the panel renders.
 *
 * The freeze reason is a free-text field, so it is trimmed and collapsed here
 * rather than in JSX; an empty reason falls back to an explicit dash so the
 * readout never collapses to a blank row.
 *
 * `updatedAt`, `updatedBy`, and `reason` are optional when the state was read
 * directly from the contract query endpoint. `undefined` fields return `null`
 * so the panel can omit those rows instead of rendering blanks.
 */
export function getContractPauseReadouts(state: ContractPauseState): {
  contractId: string;
  phase: string;
  updatedAt: string | null;
  updatedBy: string | null;
  reason: string | null;
} {
  const trimmedReason =
    state.reason !== undefined ? sanitizePauseField(state.reason) : undefined;
  return {
    contractId: sanitizePauseField(state.contractId) || "—",
    phase: getContractPausePhaseLabel(state.paused),
    updatedAt:
      state.updatedAt !== undefined
        ? sanitizePauseField(state.updatedAt) || "—"
        : null,
    updatedBy:
      state.updatedBy !== undefined
        ? sanitizePauseField(state.updatedBy) || "—"
        : null,
    reason:
      trimmedReason !== undefined
        ? trimmedReason || "—"
        : null,
  };
}

/**
 * The query method sent to `POST /api/jobs/query` to read the pause state.
 * When `is_emergency_paused` is supported (escrow-backend #1164), this same
 * function accepts both method names in the response.
 */
export const PAUSE_QUERY_METHOD = "is_paused";

/**
 * Queries the emergency freeze state for a contract.
 *
 * Sends `POST /api/jobs/query` with `{ contractId, method: "is_paused" }` and
 * reads `Boolean(data.result)` from the standard `{ success, data: { contractId,
 * method, result } }` envelope. The same parser accepts responses where
 * `method` is `"is_emergency_paused"` (escrow-backend #1164) so no frontend
 * change is needed when that lands.
 *
 * `updatedAt`, `updatedBy`, and `reason` are treated as optional: they are
 * present when the backend enriches the response from the event log, but
 * absent when the response comes directly from the contract query. The panel
 * hides those rows when the fields are absent.
 *
 * Returns `null` on a non-ok response, an unexpected payload shape, or a
 * network error, so the panel renders an explicit error state and disables the
 * toggle rather than acting on fabricated data (#629).
 *
 * Defaults to `BACKEND_URL` + the configured `CONTRACT_ID`.
 */
export async function fetchContractPauseState(options?: {
  apiUrl?: string;
  signal?: AbortSignal;
}): Promise<ContractPauseState | null> {
  const contractId = CONTRACT_ID || "";

  // Allow an explicit override URL (e.g. for tests or staging) or fall back to
  // the standard query endpoint.
  const url =
    options?.apiUrl ??
    `${BACKEND_URL}/api/jobs/query`;

  try {
    const res = await fetch(url, {
      method: options?.apiUrl ? "GET" : "POST",
      headers: options?.apiUrl ? undefined : { "Content-Type": "application/json" },
      body: options?.apiUrl
        ? undefined
        : JSON.stringify({ contractId, method: PAUSE_QUERY_METHOD }),
      signal: options?.signal,
    });

    if (!res.ok) {
      console.warn(
        `${LOG_PREFIX} pause state request failed with status ${res.status}, returning null`
      );
      return null;
    }

    const raw: unknown = await res.json();

    // ── Current backend shape ───────────────────────────────────────────────
    // { success: true, data: { contractId, method, result: <boolean> } }
    // method may be "is_paused" or "is_emergency_paused".
    if (
      typeof raw === "object" &&
      raw !== null &&
      "success" in raw &&
      (raw as Record<string, unknown>).success === true &&
      "data" in raw
    ) {
      const envelope = (raw as Record<string, unknown>).data;
      if (typeof envelope === "object" && envelope !== null) {
        const data = envelope as Record<string, unknown>;

        // The result is the boolean from is_paused / is_emergency_paused.
        if (
          typeof data.result === "boolean" ||
          (typeof data.result !== "object" && data.result !== undefined)
        ) {
          const resolvedId =
            typeof data.contractId === "string" && data.contractId.length > 0
              ? data.contractId
              : contractId;

          const state: ContractPauseState = {
            contractId: resolvedId,
            paused: Boolean(data.result),
          };

          // Enrich with optional transition fields when the backend supplies them.
          if (typeof data.updatedAt === "string") state.updatedAt = data.updatedAt;
          if (typeof data.updatedBy === "string") state.updatedBy = data.updatedBy;
          if (typeof data.reason === "string") state.reason = data.reason;

          return state;
        }

        // The backend may also wrap a full ContractPauseState (all fields
        // present) inside the data envelope — accept it via isContractPauseState.
        if (isContractPauseState(envelope)) {
          return envelope;
        }
      }
    }

    // ── Legacy / bare shape ─────────────────────────────────────────────────
    // The backend may return the snapshot bare or inside { success, data }.
    const payload =
      typeof raw === "object" && raw !== null && "success" in raw && "data" in raw
        ? (raw as { data: unknown }).data
        : raw;

    if (isContractPauseState(payload)) {
      return payload;
    }

    console.warn(`${LOG_PREFIX} pause state response missing fields, returning null`);
  } catch (err) {
    console.warn(`${LOG_PREFIX} pause state request threw, returning null`, err);
  }

  return null;
}

// =============================================================
// Toast notifications
// =============================================================

export interface ContractPauseToast {
  message: string;
  type: ToastType;
}

/** Toast shown when a freeze/unfreeze transaction succeeds. */
export function contractPauseSuccessToast(nextPaused: boolean): ContractPauseToast {
  return {
    type: "success",
    message: nextPaused
      ? "Contract frozen. All escrow movement is now paused."
      : "Freeze lifted. Contract is now active.",
  };
}

/** Toast shown when a freeze/unfreeze transaction fails. */
export function contractPauseErrorToast(reason: string): ContractPauseToast {
  return {
    type: "error",
    message: `Failed to update freeze state: ${reason}`,
  };
}
