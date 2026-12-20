import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import JobActivityTimeline from "../JobActivityTimeline";

const backendResponse = {
  success: true,
  data: {
    events: [
      {
        eventId: "evt-1",
        eventType: "funds_deposited",
        ledger: 123456,
        timestamp: "2026-12-01T10:00:00Z",
        txHash: "abc123def456",
        data: { amount: "1000", currency: "XLM" },
      },
      {
        eventId: "evt-2",
        eventType: "status_changed",
        ledger: 123457,
        timestamp: "2026-12-02T11:00:00Z",
        txHash: "def789abc012",
      },
    ],
    page: 1,
    limit: 20,
    nextCursor: null,
  },
};

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => backendResponse,
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("JobActivityTimeline", () => {
  it("fetches the backend's wrapped history response and renders events", async () => {
    render(<JobActivityTimeline contractId="job-1" />);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/jobs/job-1/history"),
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("includeTotal=true"),
      expect.anything(),
    );

    await waitFor(() => {
      expect(screen.getByTestId("job-activity-event-evt-1")).toBeInTheDocument();
      expect(screen.getByTestId("job-activity-event-evt-2")).toBeInTheDocument();
    });

    expect(screen.getByText("funds_deposited")).toBeInTheDocument();
    expect(screen.getByText("status_changed")).toBeInTheDocument();
    expect(screen.getByText("ledger 123456")).toBeInTheDocument();
    expect(screen.getByText("tx abc123def456")).toBeInTheDocument();
  });

  it("shows 'Unable to load activity' when the response cannot be parsed", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, events: [] }),
    });

    render(<JobActivityTimeline contractId="job-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("job-activity-error")).toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { name: /Unable to load activity/i })).toBeInTheDocument();
  });

  it("shows empty state when there are no events", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: { events: [], page: 1, limit: 20, nextCursor: null },
      }),
    });

    render(<JobActivityTimeline contractId="job-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("job-activity-empty")).toBeInTheDocument();
    });
  });

  it("uses initialEvents when provided and skips the fetch", () => {
    const initialEvents = [
      {
        eventId: "evt-init",
        eventType: "milestone_created",
        ledger: 50000,
        timestamp: "2026-11-01T09:00:00Z",
        txHash: "init000",
      },
    ];

    render(<JobActivityTimeline contractId="job-1" initialEvents={initialEvents} />);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("job-activity-event-evt-init")).toBeInTheDocument();
    expect(screen.getByText("milestone_created")).toBeInTheDocument();
  });
});
