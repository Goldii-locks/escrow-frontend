import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { ApprovalSpeedSummary } from "@/app/components/ApprovalSpeedSummary";
import { BACKEND_URL } from "@/app/lib/transactions";

// Test fixtures
const clientOnlyFixture = {
  success: true,
  data: {
    address: "GCLIENT1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    asClient: { count: 3, averageSeconds: 86400, medianSeconds: 43200, autoReleased: 1 },
    asFreelancer: { count: 0, averageSeconds: null, medianSeconds: null, autoReleased: 0 },
  },
};

const freelancerOnlyFixture = {
  success: true,
  data: {
    address: "GFREELANCER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    asClient: { count: 0, averageSeconds: null, medianSeconds: null, autoReleased: 0 },
    asFreelancer: { count: 2, averageSeconds: 172800, medianSeconds: 129600, autoReleased: 0 },
  },
};

const bothFixture = {
  success: true,
  data: {
    address: "GBOTH1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    asClient: { count: 5, averageSeconds: 604800, medianSeconds: 432000, autoReleased: 2 },
    asFreelancer: { count: 3, averageSeconds: 86400, medianSeconds: 43200, autoReleased: 1 },
  },
};

const emptyFixture = {
  success: true,
  data: {
    address: "GEMPTY1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    asClient: { count: 0, averageSeconds: null, medianSeconds: null, autoReleased: 0 },
    asFreelancer: { count: 0, averageSeconds: null, medianSeconds: null, autoReleased: 0 },
  },
};

describe("ApprovalSpeedSummary", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.useFakeTimers();
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    global.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it("renders client line when only client data exists", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(clientOnlyFixture),
    });

    render(<ApprovalSpeedSummary address="GCLIENT1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.getByText(/As client:/)).toBeInTheDocument();
      expect(screen.getByText(/you approve in/)).toBeInTheDocument();
      expect(screen.getByText(/1\.0 days/)).toBeInTheDocument();
      expect(screen.getByText(/3 milestones/)).toBeInTheDocument();
      expect(screen.getByText(/1 auto-released/)).toBeInTheDocument();
    });

    expect(screen.queryByText(/As freelancer:/)).not.toBeInTheDocument();
  });

  it("renders freelancer line when only freelancer data exists", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(freelancerOnlyFixture),
    });

    render(<ApprovalSpeedSummary address="GFREELANCER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.getByText(/As freelancer:/)).toBeInTheDocument();
      expect(screen.getByText(/you are approved in/)).toBeInTheDocument();
      expect(screen.getByText(/2\.0 days/)).toBeInTheDocument();
      expect(screen.getByText(/2 milestones/)).toBeInTheDocument();
    });

    expect(screen.queryByText(/As client:/)).not.toBeInTheDocument();
  });

  it("renders both lines when both roles have data", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(bothFixture),
    });

    render(<ApprovalSpeedSummary address="GBOTH1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.getByText(/As client:/)).toBeInTheDocument();
      expect(screen.getByText(/As freelancer:/)).toBeInTheDocument();
    });
  });

  it("renders nothing when both counts are zero", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(emptyFixture),
    });

    render(<ApprovalSpeedSummary address="GEMPTY1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.queryByText(/As client:/)).not.toBeInTheDocument();
      expect(screen.queryByText(/As freelancer:/)).not.toBeInTheDocument();
      expect(screen.queryByTestId("approval-speed-summary")).not.toBeInTheDocument();
    });
  });

  it("renders nothing on 404 (route not deployed)", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: false,
      status: 404,
    });

    render(<ApprovalSpeedSummary address="GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.queryByTestId("approval-speed-summary")).not.toBeInTheDocument();
    });
  });

  it("renders nothing on network error", async () => {
    (global.fetch as vi.Mock).mockRejectedValue(new Error("Network error"));

    render(<ApprovalSpeedSummary address="GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.queryByTestId("approval-speed-summary")).not.toBeInTheDocument();
    });
  });

  it("renders nothing on 500 error", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: false,
      status: 500,
    });

    render(<ApprovalSpeedSummary address="GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.queryByTestId("approval-speed-summary")).not.toBeInTheDocument();
    });
  });

  it("uses correct endpoint URL", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(clientOnlyFixture),
    });

    const address = "GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    render(<ApprovalSpeedSummary address={address} />);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `${BACKEND_URL}/api/wallets/${encodeURIComponent(address)}/approval-times`
      );
    });
  });
});