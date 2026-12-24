import { describe, it, expect, vi, beforeEach, afterEach, waitFor } from "vitest";
import { render, screen } from "@testing-library/react";
import ArbiterProfilePage from "@/app/(app)/arbiter/page";
import { BACKEND_URL } from "@/app/lib/transactions";

// Test fixture
const profileFixture = {
  success: true,
  data: {
    address: "GARBITER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    summary: {
      disputes: 4,
      open: 1,
      released: 1,
      refunded: 1,
      split: 1,
      escalated: 0,
    },
    disputes: [
      {
        contractId: "CCONTRACT1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        milestoneIndex: 0,
        raisedAt: 1765600000,
        resolvedAt: 1765700000,
        resolutionSeconds: 100000,
        outcome: "released",
        evidenceCount: 2,
        escalated: false,
      },
      {
        contractId: "CCONTRACT2BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
        milestoneIndex: 1,
        raisedAt: 1765500000,
        resolvedAt: 1765550000,
        resolutionSeconds: 50000,
        outcome: "refunded",
        evidenceCount: 1,
        escalated: false,
      },
      {
        contractId: "CCONTRACT3CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC",
        milestoneIndex: 0,
        raisedAt: 1765400000,
        resolvedAt: 1765480000,
        resolutionSeconds: 80000,
        outcome: "split",
        evidenceCount: 3,
        escalated: true,
      },
      {
        contractId: "CCONTRACT4DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
        milestoneIndex: 2,
        raisedAt: 1765300000,
        resolvedAt: null,
        resolutionSeconds: null,
        outcome: "open",
        evidenceCount: 0,
        escalated: false,
      },
    ],
    nextCursor: null,
  },
};

const emptyFixture = {
  success: true,
  data: {
    address: "GARBITER2BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    summary: {
      disputes: 0,
      open: 0,
      released: 0,
      refunded: 0,
      split: 0,
      escalated: 0,
    },
    disputes: [],
    nextCursor: null,
  },
};

describe("Arbiter Profile Page", () => {
  const originalFetch = global.fetch;
  const originalLocation = window.location;

  beforeEach(() => {
    vi.useFakeTimers();
    global.fetch = vi.fn();
    // Mock window.location.search
    delete (window as any).location;
    window.location = { ...originalLocation, search: "?a=GARBITER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" } as any;
  });

  afterEach(() => {
    vi.useRealTimers();
    global.fetch = originalFetch;
    window.location = originalLocation;
    vi.clearAllMocks();
  });

  const renderPage = () => {
    return render(<ArbiterProfilePage />);
  };

  it("shows loading state initially", () => {
    (global.fetch as vi.Mock).mockImplementation(() => new Promise(() => {}));

    renderPage();

    expect(screen.getByText(/Arbiter Profile/)).toBeInTheDocument();
    // Should show loading skeleton
    expect(screen.getByTestId(/skeleton/i) || document.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("renders profile when fetch succeeds", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(profileFixture),
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText("Arbiter GARBITER…AAAA")).toBeInTheDocument();
      expect(screen.getByText("GARBITER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")).toBeInTheDocument();
    });
  });

  it("renders summary cards with correct counts", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(profileFixture),
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText("Total Disputes")).toBeInTheDocument();
      expect(screen.getByText("4")).toBeInTheDocument(); // total disputes
      expect(screen.getByText("Open")).toBeInTheDocument();
      expect(screen.getByText("1")).toBeInTheDocument(); // open
      expect(screen.getByText("Released")).toBeInTheDocument();
      expect(screen.getByText("Refunded")).toBeInTheDocument();
      expect(screen.getByText("Split")).toBeInTheDocument();
      expect(screen.getByText("Escalated")).toBeInTheDocument();
    });
  });

  it("renders dispute table with all columns", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(profileFixture),
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText("Dispute History")).toBeInTheDocument();
      expect(screen.getByText("Contract")).toBeInTheDocument();
      expect(screen.getByText("Milestone")).toBeInTheDocument();
      expect(screen.getByText("Raised")).toBeInTheDocument();
      expect(screen.getByText("Resolved")).toBeInTheDocument();
      expect(screen.getByText("Duration")).toBeInTheDocument();
      expect(screen.getByText("Outcome")).toBeInTheDocument();
      expect(screen.getByText("Evidence")).toBeInTheDocument();
      expect(screen.getByText("Escalated")).toBeInTheDocument();
    });
  });

  it("renders dispute rows with correct data", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(profileFixture),
    });

    renderPage();

    await waitFor(() => {
      // Check first dispute (released)
      expect(screen.getByText("CCONTRACT…AAAA")).toBeInTheDocument();
      expect(screen.getByText("Released to freelancer")).toBeInTheDocument();
      expect(screen.getByText("2")).toBeInTheDocument(); // evidence count
      // Check second dispute (refunded)
      expect(screen.getByText("Refunded to client")).toBeInTheDocument();
      // Check third dispute (split, escalated)
      expect(screen.getByText("Split between parties")).toBeInTheDocument();
      expect(screen.getByText("3")).toBeInTheDocument(); // evidence count
      // Check escalated badge
      expect(screen.getByTitle("Escalated")).toBeInTheDocument();
      // Check fourth dispute (open)
      expect(screen.getByText("Open")).toBeInTheDocument();
      expect(screen.getByText("—")).toBeInTheDocument(); // no resolution time
    });
  });

  it("shows empty state when no disputes", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(emptyFixture),
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText("No disputes found for this arbiter.")).toBeInTheDocument();
    });
  });

  it("shows error when arbiter not found (404)", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: false,
      status: 404,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText("Arbiter not found")).toBeInTheDocument();
    });
  });

  it("shows error on network failure", async () => {
    (global.fetch as vi.Mock).mockRejectedValue(new Error("Network error"));

    renderPage();

    await waitFor(() => {
      expect(screen.getByText("Network error")).toBeInTheDocument();
    });
  });

  it("shows error when no address in query param", () => {
    // Mock location without search param
    delete (window as any).location;
    window.location = { ...originalLocation, search: "" } as any;

    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(profileFixture),
    });

    renderPage();

    expect(screen.getByText("No arbiter address provided")).toBeInTheDocument();
  });

  it("uses correct endpoint URL", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(profileFixture),
    });

    renderPage();

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `${BACKEND_URL}/api/arbiters/GARBITER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA?limit=20`
      );
    });
  });

  it("formats duration correctly", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(profileFixture),
    });

    renderPage();

    await waitFor(() => {
      // 100000 seconds = 27.8h
      expect(screen.getByText("27.8h")).toBeInTheDocument();
      // 50000 seconds = 13.9h
      expect(screen.getByText("13.9h")).toBeInTheDocument();
      // 80000 seconds = 22.2h
      expect(screen.getByText("22.2h")).toBeInTheDocument();
    });
  });

  it("shows pagination when cursor exists", async () => {
    const fixtureWithCursor = {
      ...profileFixture,
      data: {
        ...profileFixture.data,
        nextCursor: "next-page-cursor",
      },
    };

    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(fixtureWithCursor),
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText("Load more disputes")).toBeInTheDocument();
    });
  });
});