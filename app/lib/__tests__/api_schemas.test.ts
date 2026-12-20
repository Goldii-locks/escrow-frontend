import { describe, expect, it } from "vitest";
import {
  HistoryEventSchema,
  HistoryResponseSchema,
  mapHistoryEvent,
  parseHistoryResponse,
  type HistoryEvent,
} from "../api_schemas";

const backendEvent: HistoryEvent = {
  eventId: "evt-1",
  eventType: "funds_deposited",
  ledger: 123456,
  timestamp: "2026-12-01T10:00:00Z",
  txHash: "abc123def456",
  data: { amount: "1000", currency: "XLM" },
};

const backendResponse = {
  success: true,
  data: {
    events: [backendEvent],
    page: 1,
    limit: 20,
    nextCursor: null,
  },
};

describe("api_schemas - HistoryResponse parsing", () => {
  it("parses the backend's camelCase response shape", () => {
    const parsed = parseHistoryResponse(backendResponse);
    expect(parsed.success).toBe(true);
    expect(parsed.data.events).toHaveLength(1);
    expect(parsed.data.events[0].eventId).toBe("evt-1");
    expect(parsed.data.events[0].eventType).toBe("funds_deposited");
    expect(parsed.data.events[0].ledger).toBe(123456);
    expect(parsed.data.events[0].txHash).toBe("abc123def456");
  });

  it("rejects a payload missing the wrapped data field", () => {
    expect(() => parseHistoryResponse({ success: true })).toThrow();
  });

  it("rejects a payload with top-level events instead of data.events", () => {
    expect(() =>
      parseHistoryResponse({ success: true, events: [backendEvent] }),
    ).toThrow();
  });

  it("rejects an event using legacy snake_case field names", () => {
    const badEvent = {
      ...backendEvent,
      event_type: "funds_deposited",
    };
    delete (badEvent as Record<string, unknown>).eventType;
    expect(() =>
      parseHistoryResponse({
        success: true,
        data: { events: [badEvent], page: 1, limit: 20 },
      }),
    ).toThrow();
  });
});

describe("api_schemas - mapHistoryEvent", () => {
  it("maps camelCase fields onto rendered fields", () => {
    const mapped = mapHistoryEvent(backendEvent);
    expect(mapped.id).toBe("evt-1");
    expect(mapped.type).toBe("funds_deposited");
    expect(mapped.ledger).toBe(123456);
    expect(mapped.txHash).toBe("abc123def456");
    expect(mapped.timestamp).toBe("2026-12-01T10:00:00Z");
    expect(mapped.data).toEqual({ amount: "1000", currency: "XLM" });
    expect(mapped.source).toBe(backendEvent);
  });

  it("handles an event without optional data", () => {
    const noData: HistoryEvent = {
      eventId: "evt-2",
      eventType: "status_changed",
      ledger: 99999,
      timestamp: "2026-12-02T10:00:00Z",
      txHash: "xyz789",
    };
    const mapped = mapHistoryEvent(noData);
    expect(mapped.data).toBeUndefined();
  });
});
