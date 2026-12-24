import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AdminStatsOverview from "@/app/components/AdminStatsOverview";
import { fetchStatsOverview } from "@/app/lib/admin";
import { StatsOverviewSchema } from "@/app/lib/api_schemas";

function overviewBody(days = 30) {
  return {
    success: true,
    data: {
      jobs: { open: 5, closed: 3, disputed: 1 },
      days: Array.from({ length: days }, (_, i) => ({
        date: `2026-12-${String(i + 1).padStart(2, "0")}`,
        jobsCreated: i % 4,
        funded: { TOKEN: "100" },
        released: {},
      })),
      updatedAt: "2026-12-24T10:00:00.000Z",
    },
  };
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("StatsOverviewSchema", () => {
  it("accepts the backend response shape", () => {
    expect(StatsOverviewSchema.safeParse(overviewBody()).success).toBe(true);
  });

  it("rejects a malformed date and negative counts", () => {
    const bad = overviewBody(1);
    bad.data.days[0].date = "12/01/2026";
    expect(StatsOverviewSchema.safeParse(bad).success).toBe(false);
    const neg = overviewBody(1);
    neg.data.jobs.open = -1;
    expect(StatsOverviewSchema.safeParse(neg).success).toBe(false);
  });
});

describe("fetchStatsOverview", () => {
  it("returns the parsed data on success", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => overviewBody() });
    const result = await fetchStatsOverview();
    expect(result?.jobs).toEqual({ open: 5, closed: 3, disputed: 1 });
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/stats\/overview$/);
  });

  it("returns null on a non-OK response, a bad body, or a network error", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
    expect(await fetchStatsOverview()).toBeNull();
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ success: true, data: {} }) });
    expect(await fetchStatsOverview()).toBeNull();
    fetchMock.mockRejectedValueOnce(new Error("down"));
    expect(await fetchStatsOverview()).toBeNull();
  });
});

describe("AdminStatsOverview", () => {
  it("shows counts, a bar per day and a table row per day", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => overviewBody() });
    render(<AdminStatsOverview />);

    expect(screen.getByTestId("admin-stats-loading")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("admin-stats-cards")).toBeInTheDocument());

    const cards = screen.getAllByTestId("admin-stat-card").map((c) => c.textContent);
    expect(cards).toEqual(["Open jobs5", "Closed jobs3", "Disputed jobs1"]);
    expect(screen.getAllByTestId("admin-stats-bar")).toHaveLength(30);
    expect(screen.getByTestId("admin-stats-chart")).toHaveAttribute("role", "img");
    expect(screen.getByTestId("admin-stats-table").querySelectorAll("tbody tr")).toHaveLength(30);
  });

  it("shows an error with a working Retry when the request fails", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) });
    render(<AdminStatsOverview />);
    await waitFor(() => expect(screen.getByTestId("admin-stats-error")).toBeInTheDocument());

    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => overviewBody(2) });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByTestId("admin-stats-cards")).toBeInTheDocument());
    expect(screen.getAllByTestId("admin-stats-bar")).toHaveLength(2);
  });
});
