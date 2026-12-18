// @vitest-environment jsdom
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "@/app/(app)/dashboard/page";
import { resetSafeStorageCache } from "@/app/lib/safe_storage";

const mockUseWallet = vi.fn();
const mockUseToast = vi.fn();
const mockUseActionStates = vi.fn();

vi.mock("@/app/context/WalletContext", () => ({
  useWallet: () => mockUseWallet(),
}));

vi.mock("@/app/context/ToastContext", () => ({
  useToast: () => mockUseToast(),
}));

vi.mock("@/app/components/Navbar", () => ({
  default: () => <div data-testid="navbar" />,
}));

vi.mock("@/app/components/LoadingSkeleton", () => ({
  default: () => <div data-testid="loading-skeleton" />,
}));

vi.mock("@/app/components/MilestoneCard", () => ({
  default: () => <div data-testid="milestone-card" />,
}));

vi.mock("@/app/components/EmptyStateCard", () => ({
  default: ({
    testId,
    ariaLabel,
    title,
    description,
    icon,
    badges,
    statusTitle,
  }: {
    testId?: string;
    ariaLabel?: string;
    title: string;
    description: string;
    icon?: string;
    badges?: string[];
    statusTitle?: boolean;
  }) => (
    <div
      data-testid={testId}
      role="region"
      aria-label={ariaLabel}
      className="border rounded-lg bg-surface-card p-4 flex flex-col items-center text-center gap-4"
    >
      <div data-testid="empty-state-icon" aria-hidden="true">
        {icon}
      </div>
      <h2
        className="font-semibold"
        role={statusTitle ? "status" : undefined}
        aria-live={statusTitle ? "polite" : undefined}
      >
        {title}
      </h2>
      <p className="text-sm text-gray-400">{description}</p>
      <div className="flex flex-wrap gap-2 justify-center">
        {badges?.map((badge) => (
          <span
            key={badge}
            className="text-xs px-2 py-0.5 rounded-full border border-gray-700 bg-gray-800 text-gray-200"
            role="status"
            aria-label={`Role: ${badge}`}
          >
            {badge}
          </span>
        ))}
      </div>
    </div>
  ),
}));

vi.mock("@/app/hooks/useActionStates", () => ({
  useActionStates: () => mockUseActionStates(),
}));

const ADDRESS = "GCLIENTADDRESS1234567890123456789012345678901234";

function setupMocks() {
  mockUseWallet.mockReturnValue({
    address: ADDRESS,
    signTransaction: vi.fn(),
  });
  mockUseToast.mockReturnValue({
    showToast: vi.fn(),
    toasts: [],
    hideToast: vi.fn(),
  });
  mockUseActionStates.mockReturnValue({
    getState: () => ({ phase: "idle", error: null, txHash: null }),
    isPending: () => false,
    setPhase: vi.fn(),
    setError: vi.fn(),
    setTxHash: vi.fn(),
  });
}

const cursorPage1 = {
  success: true,
  data: {
    jobs: [
      {
        id: "C0000000000000000000000000000000000000000000000000000000000000001",
        client: ADDRESS,
        freelancer: "GFREELANCER1",
        arbiter: "GARBITER1",
        funded: true,
        milestones: [],
        tokenSymbol: "USDC",
        role: "client",
      },
      {
        id: "C0000000000000000000000000000000000000000000000000000000000000002",
        client: ADDRESS,
        freelancer: "GFREELANCER2",
        arbiter: "GARBITER2",
        funded: false,
        milestones: [],
        tokenSymbol: "XLM",
        role: "client",
      },
      {
        id: "C0000000000000000000000000000000000000000000000000000000000000003",
        client: ADDRESS,
        freelancer: "GFREELANCER3",
        arbiter: "GARBITER3",
        funded: true,
        milestones: [],
        tokenSymbol: "USDC",
        role: "client",
      },
    ],
    page: 1,
    limit: 3,
    total: 10,
    nextCursor: "eyJpIjoxLCJjIjoiQy4uLiJ9",
  },
};

const cursorPage2 = {
  success: true,
  data: {
    jobs: [
      {
        id: "C0000000000000000000000000000000000000000000000000000000000000004",
        client: ADDRESS,
        freelancer: "GFREELANCER4",
        arbiter: "GARBITER4",
        funded: true,
        milestones: [],
        tokenSymbol: "USDC",
        role: "client",
      },
      {
        id: "C0000000000000000000000000000000000000000000000000000000000000005",
        client: ADDRESS,
        freelancer: "GFREELANCER5",
        arbiter: "GARBITER5",
        funded: false,
        milestones: [],
        tokenSymbol: "XLM",
        role: "client",
      },
      {
        id: "C0000000000000000000000000000000000000000000000000000000000000006",
        client: ADDRESS,
        freelancer: "GFREELANCER6",
        arbiter: "GARBITER6",
        funded: true,
        milestones: [],
        tokenSymbol: "USDC",
        role: "client",
      },
    ],
    page: 2,
    limit: 3,
    total: 10,
    nextCursor: "eyJpIjoyLCJjIjoiQy4uLiJ9",
  },
};

const cursorPage3 = {
  success: true,
  data: {
    jobs: [
      {
        id: "C0000000000000000000000000000000000000000000000000000000000000007",
        client: ADDRESS,
        freelancer: "GFREELANCER7",
        arbiter: "GARBITER7",
        funded: true,
        milestones: [],
        tokenSymbol: "XLM",
        role: "client",
      },
      {
        id: "C0000000000000000000000000000000000000000000000000000000000000008",
        client: ADDRESS,
        freelancer: "GFREELANCER8",
        arbiter: "GARBITER8",
        funded: false,
        milestones: [],
        tokenSymbol: "USDC",
        role: "client",
      },
      {
        id: "C0000000000000000000000000000000000000000000000000000000000000009",
        client: ADDRESS,
        freelancer: "GFREELANCER9",
        arbiter: "GARBITER9",
        funded: true,
        milestones: [],
        tokenSymbol: "USDC",
        role: "client",
      },
    ],
    page: 3,
    limit: 3,
    total: 10,
  },
};

const legacyResponse = {
  success: true,
  data: {
    jobs: [
      {
        id: "CDD5WKK3WT3QVKXMXTJNDIXE4T73FK6GGXDSD6UTJAH6YYZU52SQ4MUH",
        client: ADDRESS,
        freelancer: "GFREELANCER1",
        arbiter: "GARBITER1",
        funded: true,
        milestones: [],
        tokenSymbol: "USDC",
        role: "client",
      },
      {
        id: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAASOMETHING",
        client: ADDRESS,
        freelancer: "GFREELANCER2",
        arbiter: "GARBITER2",
        funded: false,
        milestones: [],
        tokenSymbol: "XLM",
        role: "client",
      },
    ],
    page: 1,
    limit: 5,
    total: 2,
  },
};

describe("Dashboard — cursor paging and search (#1125)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetSafeStorageCache();
    setupMocks();
  });

  let fetchSpy: ReturnType<typeof vi.fn>;

  function stubFetch(response: unknown) {
    fetchSpy = vi.fn().mockResolvedValue({ json: async () => response });
    vi.stubGlobal("fetch", fetchSpy);
  }

  /** Serves cursorPage1 → 2 → 3 by the `cursor` query param, not by call order. */
  function stubCursorFetch() {
    fetchSpy = vi.fn().mockImplementation((url: string) => {
      const cursor = new URL(String(url)).searchParams.get("cursor");
      const page =
        cursor === cursorPage2.data.nextCursor
          ? cursorPage3
          : cursor === cursorPage1.data.nextCursor
            ? cursorPage2
            : cursorPage1;
      return Promise.resolve({ json: async () => page });
    });
    vi.stubGlobal("fetch", fetchSpy);
  }

  /** URLs of the by-wallet list requests, in order. */
  function walletUrls(): string[] {
    return fetchSpy.mock.calls.map((c) => String(c[0])).filter((u) => u.includes("/by-wallet/"));
  }

  it("uses cursor paging when backend returns nextCursor", async () => {
    stubFetch(cursorPage1);
    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("dashboard-list-item")).toHaveLength(3);
    });

    // "Newer" button present, "Older" disabled on first page
    expect(screen.getByRole("button", { name: /Newer/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Older/ })).toBeDisabled();
    // No numbered page buttons
    expect(screen.queryByText("1")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Previous page/ })).not.toBeInTheDocument();
  });

  it("follows cursor to next page on Newer", async () => {
    stubCursorFetch();

    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("dashboard-list-item")).toHaveLength(3);
    });

    // Click Newer to go to page 2
    fireEvent.click(screen.getByRole("button", { name: /Newer/ }));

    await waitFor(() => {
      // Page indicator shows page 2
      expect(screen.getByText(/Page 2 of/)).toBeInTheDocument();
    });

    // Verify cursor was sent in the second fetch
    const urls = walletUrls();
    expect(urls[0]).not.toContain("cursor=");
    expect(urls.some((u) => u.includes("cursor="))).toBe(true);
  });

  it("disables Newer at the last page", async () => {
    stubCursorFetch();

    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("dashboard-list-item")).toHaveLength(3);
    });

    // Go to page 2
    fireEvent.click(screen.getByRole("button", { name: /Newer/ }));
    await waitFor(() => {
      expect(screen.getByText(/Page 2 of/)).toBeInTheDocument();
    });

    // Go to page 3 (last)
    fireEvent.click(screen.getByRole("button", { name: /Newer/ }));
    await waitFor(() => {
      expect(screen.getByText(/Page 3 of/)).toBeInTheDocument();
    });

    // Newer should now be disabled (no nextCursor on page 3)
    expect(screen.getByRole("button", { name: /Newer/ })).toBeDisabled();
    // Older should be enabled
    expect(screen.getByRole("button", { name: /Older/ })).not.toBeDisabled();
  });

  it("resets cursor when role filter changes", async () => {
    stubFetch(cursorPage1);
    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("dashboard-list-item")).toHaveLength(3);
    });

    // Click Newer to advance
    fireEvent.click(screen.getByRole("button", { name: /Newer/ }));
    await waitFor(() => {
      expect(screen.getByText(/Page 2 of/)).toBeInTheDocument();
    });

    // Change role filter → cursor resets back to page 1
    fireEvent.click(screen.getByRole("button", { name: "Filter jobs: As Freelancer" }));

    await waitFor(() => {
      expect(screen.getByText(/Page 1 of/)).toBeInTheDocument();
    });
  });

  it("resets cursor when state filter changes", async () => {
    stubFetch(cursorPage1);
    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("dashboard-list-item")).toHaveLength(3);
    });

    fireEvent.click(screen.getByRole("button", { name: /Newer/ }));
    await waitFor(() => {
      expect(screen.getByText(/Page 2 of/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Filter jobs: Open state" }));

    await waitFor(() => {
      expect(screen.getByText(/Page 1 of/)).toBeInTheDocument();
    });
  });

  it("page size select offers 5, 10, 25, 50 and sends limit", async () => {
    stubFetch(cursorPage1);
    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("dashboard-list-item")).toHaveLength(3);
    });

    // Change page size to 25
    const select = screen.getByLabelText(/Jobs per page/);
    fireEvent.change(select, { target: { value: "25" } });

    await waitFor(() => {
      // Verify limit=25 was sent by checking the fetch call
      const urls = walletUrls();
      const lastUrl = urls[urls.length - 1];
      expect(lastUrl).toContain("limit=25");
    });
  });

  it("falls back to page size 5 on bad stored value", async () => {
    resetSafeStorageCache();
    const storage = (globalThis as { localStorage: Storage }).localStorage;
    storage.setItem("dashboard_page_size", "999");

    stubFetch(cursorPage1);
    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("dashboard-list-item")).toHaveLength(3);
    });

    await waitFor(() => {
      const urls = walletUrls();
      const lastUrl = urls[urls.length - 1];
      expect(lastUrl).toContain("limit=5");
    });
  });

  it("against legacy response without nextCursor, keeps numbered pages and local search", async () => {
    stubFetch(legacyResponse);
    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("dashboard-list-item")).toHaveLength(2);
    });

    // Numbered pager present, no cursor buttons
    expect(screen.getByRole("button", { name: /^Previous page/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Next page/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Newer/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Older/ })).not.toBeInTheDocument();

    // Search works client-side
    const input = screen.getByLabelText("Search by contract ID");
    fireEvent.change(input, { target: { value: "CDD5" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit search query" }));

    await waitFor(() => {
      expect(screen.getAllByTestId("dashboard-list-item")).toHaveLength(1);
    });
  });

  it("search sends q parameter to backend in cursor mode", async () => {
    stubFetch(cursorPage1);
    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("dashboard-list-item")).toHaveLength(3);
    });

    fireEvent.change(screen.getByLabelText("Search by contract ID"), {
      target: { value: "C0003" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit search query" }));

    await waitFor(() => {
      expect(walletUrls().some((u) => u.includes("q=C0003"))).toBe(true);
    });
  });
});
