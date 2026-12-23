import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACCEPTANCE_SCAN_LIMIT,
  acceptanceBlockedMessage,
  acceptanceFromEvents,
  fetchJobAcceptance,
  isJobAccepted,
  mergeAcceptance,
} from "@/app/lib/job_acceptance";

const CONTRACT_ID = "C" + "A".repeat(55);

// ---------------------------------------------------------------------------
// History envelope helpers
// ---------------------------------------------------------------------------

/**
 * Legacy flat response shape: { success, events, total?, ... }
 * Mirrors the original backend before the data-wrapper was added.
 */
function legacyEnvelope(events: unknown[], overrides: Record<string, unknown> = {}) {
  return { success: true, events, total: events.length, page: 1, limit: 100, ...overrides };
}

/**
 * Current backend shape: { success, data: { events, total, page, limit } }
 * Each event carries camelCase `eventType` and a parsed `data` object.
 */
function currentEnvelope(events: unknown[], total?: number) {
  return {
    success: true,
    data: {
      events,
      total: total ?? events.length,
      page: 1,
      limit: 100,
    },
  };
}

/** Builds a current-shape event with eventType and parsed data. */
function currentEvent(eventType: string, acceptanceMask?: number): Record<string, unknown> {
  return {
    eventType,
    ...(acceptanceMask !== undefined ? { data: { acceptance_mask: acceptanceMask } } : {}),
  };
}

/** Builds a legacy-shape event with event_type and data_json string. */
function legacyEvent(event_type: string, acceptanceMask?: number): Record<string, unknown> {
  return {
    event_type,
    ...(acceptanceMask !== undefined
      ? { data_json: JSON.stringify({ acceptance_mask: acceptanceMask }) }
      : {}),
  };
}

function stubFetch(body: unknown, ok = true) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    json: async () => body,
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// ---------------------------------------------------------------------------
// acceptanceFromEvents — shared logic (both shapes go through the same fn)
// ---------------------------------------------------------------------------

describe("acceptanceFromEvents (#802)", () => {
  it("treats an empty history as not accepted", () => {
    expect(acceptanceFromEvents([])).toEqual({
      freelancerAccepted: false,
      arbiterAccepted: false,
    });
  });

  it("maps the acceptjob and acceptarb topics (legacy event_type)", () => {
    expect(acceptanceFromEvents([{ event_type: "acceptjob" }])).toEqual({
      freelancerAccepted: true,
      arbiterAccepted: false,
    });
    expect(acceptanceFromEvents([{ event_type: "acceptarb" }])).toEqual({
      freelancerAccepted: false,
      arbiterAccepted: true,
    });
    expect(
      acceptanceFromEvents([{ event_type: "acceptjob" }, { event_type: "acceptarb" }])
    ).toEqual({ freelancerAccepted: true, arbiterAccepted: true });
  });

  it("maps the acceptjob and acceptarb topics (current eventType camelCase)", () => {
    expect(acceptanceFromEvents([{ eventType: "acceptjob" }])).toEqual({
      freelancerAccepted: true,
      arbiterAccepted: false,
    });
    expect(acceptanceFromEvents([{ eventType: "acceptarb" }])).toEqual({
      freelancerAccepted: false,
      arbiterAccepted: true,
    });
  });

  it("reads the cumulative mask from data_json (legacy string field)", () => {
    const accepted = acceptanceFromEvents([
      { event_type: "other", data_json: JSON.stringify({ acceptance_mask: 3 }) },
    ]);
    expect(accepted).toEqual({ freelancerAccepted: true, arbiterAccepted: true });
  });

  it("reads the cumulative mask from the parsed data object (current shape)", () => {
    const accepted = acceptanceFromEvents([
      { eventType: "other", data: { acceptance_mask: 3 } },
    ]);
    expect(accepted).toEqual({ freelancerAccepted: true, arbiterAccepted: true });
  });

  it("accepts the camelCase mask (acceptanceMask) in the parsed data object", () => {
    const accepted = acceptanceFromEvents([
      { eventType: "other", data: { acceptanceMask: 2 } },
    ]);
    expect(accepted).toEqual({ freelancerAccepted: false, arbiterAccepted: true });
  });

  it("accepts the camelCase mask older rows may carry in data_json", () => {
    const accepted = acceptanceFromEvents([
      { event_type: "other", data_json: JSON.stringify({ acceptanceMask: 2 }) },
    ]);
    expect(accepted).toEqual({ freelancerAccepted: false, arbiterAccepted: true });
  });

  it("ignores malformed payloads and unknown event types", () => {
    expect(
      acceptanceFromEvents([
        { event_type: "deliver", data_json: "{not json" },
        { event_type: "fund", data_json: JSON.stringify({ acceptance_mask: "3" }) },
      ])
    ).toEqual({ freelancerAccepted: false, arbiterAccepted: false });
  });
});

// ---------------------------------------------------------------------------
// mergeAcceptance
// ---------------------------------------------------------------------------

describe("mergeAcceptance (#802)", () => {
  it("keeps the bits already read, because acceptance never reverses", () => {
    expect(
      mergeAcceptance(
        { freelancerAccepted: true, arbiterAccepted: false },
        { freelancerAccepted: false, arbiterAccepted: false }
      )
    ).toEqual({ freelancerAccepted: true, arbiterAccepted: false });
  });

  it("adds newly read bits", () => {
    expect(
      mergeAcceptance(
        { freelancerAccepted: true, arbiterAccepted: false },
        { freelancerAccepted: true, arbiterAccepted: true }
      )
    ).toEqual({ freelancerAccepted: true, arbiterAccepted: true });
  });

  it("keeps whichever side is known when the other is unreadable", () => {
    const known = { freelancerAccepted: true, arbiterAccepted: false };
    expect(mergeAcceptance(null, known)).toEqual(known);
    expect(mergeAcceptance(known, null)).toEqual(known);
  });
});

// ---------------------------------------------------------------------------
// isJobAccepted / acceptanceBlockedMessage
// ---------------------------------------------------------------------------

describe("isJobAccepted / acceptanceBlockedMessage (#802)", () => {
  it("requires both parties", () => {
    expect(isJobAccepted(null)).toBe(false);
    expect(isJobAccepted({ freelancerAccepted: true, arbiterAccepted: false })).toBe(false);
    expect(isJobAccepted({ freelancerAccepted: true, arbiterAccepted: true })).toBe(true);
  });

  it("explains which acceptance is missing", () => {
    expect(acceptanceBlockedMessage(null)).toBeNull();
    expect(
      acceptanceBlockedMessage({ freelancerAccepted: true, arbiterAccepted: true })
    ).toBeNull();
    expect(acceptanceBlockedMessage({ freelancerAccepted: false, arbiterAccepted: false })).toBe(
      "Waiting for the freelancer and the arbiter to accept"
    );
    expect(acceptanceBlockedMessage({ freelancerAccepted: true, arbiterAccepted: false })).toBe(
      "Waiting for the arbiter to accept"
    );
    expect(acceptanceBlockedMessage({ freelancerAccepted: false, arbiterAccepted: true })).toBe(
      "Waiting for the freelancer to accept"
    );
  });
});

// ---------------------------------------------------------------------------
// fetchJobAcceptance — legacy flat shape (backwards compatibility)
// ---------------------------------------------------------------------------

describe("fetchJobAcceptance — legacy flat response shape (#802)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads the oldest page of the job history", async () => {
    const fetchMock = stubFetch(legacyEnvelope([{ event_type: "fund" }]));

    await fetchJobAcceptance(CONTRACT_ID);

    const [url] = fetchMock.mock.calls[0];
    expect(url).toContain(
      `/api/jobs/${CONTRACT_ID}/history?page=1&limit=${ACCEPTANCE_SCAN_LIMIT}`
    );
  });

  it("maps acceptance events from a legacy events array", async () => {
    stubFetch(legacyEnvelope([{ event_type: "acceptjob" }, { event_type: "acceptarb" }]));

    expect(await fetchJobAcceptance(CONTRACT_ID)).toEqual({
      freelancerAccepted: true,
      arbiterAccepted: true,
    });
  });

  it("returns null on a non-ok response", async () => {
    stubFetch({ success: false }, false);
    expect(await fetchJobAcceptance(CONTRACT_ID)).toBeNull();
  });

  it("returns null on an unexpected shape (legacy)", async () => {
    stubFetch({ success: true, noEvents: [] });
    expect(await fetchJobAcceptance(CONTRACT_ID)).toBeNull();
  });

  it("returns null on a network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network error")));
    expect(await fetchJobAcceptance(CONTRACT_ID)).toBeNull();
  });

  it("re-throws AbortError so callers can detect cancellation", async () => {
    const abortError = Object.assign(new Error("Aborted"), { name: "AbortError" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortError));

    await expect(fetchJobAcceptance(CONTRACT_ID)).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});

// ---------------------------------------------------------------------------
// fetchJobAcceptance — current backend shape { data: { events } }
// ---------------------------------------------------------------------------

describe("fetchJobAcceptance — current backend response shape (#802)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads events from data.events in the current backend shape", async () => {
    stubFetch(
      currentEnvelope([currentEvent("acceptjob", 1), currentEvent("acceptarb", 3)])
    );

    expect(await fetchJobAcceptance(CONTRACT_ID)).toEqual({
      freelancerAccepted: true,
      arbiterAccepted: true,
    });
  });

  it("extracts the mask from the parsed data object (not data_json string)", async () => {
    stubFetch(
      currentEnvelope([
        { eventType: "fund", data: { amount: "100" } },
        { eventType: "other", data: { acceptance_mask: 3 } },
      ])
    );

    expect(await fetchJobAcceptance(CONTRACT_ID)).toEqual({
      freelancerAccepted: true,
      arbiterAccepted: true,
    });
  });

  it("returns null on an unexpected shape (current)", async () => {
    stubFetch({ success: true, data: { notEvents: [] } });
    expect(await fetchJobAcceptance(CONTRACT_ID)).toBeNull();
  });

  it("freelancer-only acceptance is detected from eventType alone", async () => {
    stubFetch(currentEnvelope([currentEvent("acceptjob")]));

    expect(await fetchJobAcceptance(CONTRACT_ID)).toEqual({
      freelancerAccepted: true,
      arbiterAccepted: false,
    });
  });
});

// ---------------------------------------------------------------------------
// fetchJobAcceptance — >100 events pagination fallback
// ---------------------------------------------------------------------------

describe("fetchJobAcceptance — >100 events pagination fallback (#802)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns null (not false) when total > 100 and no acceptance events appear on the page", async () => {
    // The page only contains non-acceptance events, but total > 100 means
    // acceptance events may be on an earlier page. Must return null, not
    // { freelancerAccepted: false, arbiterAccepted: false }.
    stubFetch(
      currentEnvelope(
        Array.from({ length: 100 }, (_, i) => currentEvent(`deliver_${i}`)),
        150
      )
    );

    const result = await fetchJobAcceptance(CONTRACT_ID);
    expect(result).toBeNull();
  });

  it("recovers mask from an acceptance event on the visible page when total > 100", async () => {
    // Page contains a mix; one event carries a mask that covers both bits.
    stubFetch(
      currentEnvelope(
        [
          currentEvent("deliver"),
          currentEvent("acceptjob", 3), // mask = 3 → both bits set
          currentEvent("approve"),
        ],
        200
      )
    );

    const result = await fetchJobAcceptance(CONTRACT_ID);
    expect(result).toEqual({ freelancerAccepted: true, arbiterAccepted: true });
  });

  it("recovers partial acceptance from event type alone when no mask is on the page (total > 100)", async () => {
    stubFetch(
      currentEnvelope(
        [currentEvent("acceptjob"), currentEvent("deliver")],
        200
      )
    );

    const result = await fetchJobAcceptance(CONTRACT_ID);
    // At minimum freelancer accepted; arbiter unknown → partial result returned
    expect(result).not.toBeNull();
    expect(result?.freelancerAccepted).toBe(true);
  });

  it("works with the legacy shape for >100 events too", async () => {
    stubFetch(
      legacyEnvelope(
        [
          legacyEvent("acceptjob", 3),
          ...Array.from({ length: 99 }, () => legacyEvent("deliver")),
        ],
        { total: 150 }
      )
    );

    const result = await fetchJobAcceptance(CONTRACT_ID);
    expect(result).toEqual({ freelancerAccepted: true, arbiterAccepted: true });
  });

  it("does not trigger the fallback when total <= 100 and nothing is accepted", async () => {
    // A job with ≤ 100 events and no acceptance events genuinely has not been
    // accepted yet — must return { false, false }, not null.
    stubFetch(currentEnvelope([currentEvent("fund"), currentEvent("deliver")], 50));

    const result = await fetchJobAcceptance(CONTRACT_ID);
    expect(result).toEqual({ freelancerAccepted: false, arbiterAccepted: false });
  });
});
