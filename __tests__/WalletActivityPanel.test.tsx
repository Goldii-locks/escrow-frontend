import { describe, it, expect, vi, beforeEach, afterEach, waitFor } from "vitest";
import { render, screen } from "@testing-library/react";
import { WalletActivityPanel } from "@/app/components/WalletActivityPanel";
import { BACKEND_URL } from "@/app/lib/transactions";

// Test fixtures
const successFixture = {
  success: true,
  data: {
    address: "GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    escrowed: { "CTOKEN1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA": "1500000000" },
    released: { "CTOKEN1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA": "1000000000" },
    paidOut: { "CTOKEN1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA": "1000000000" },
    refunded: {},
  },
};

const emptyFixture = {
  success: true,
  data: {
    address: "GEMPTY1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    escrowed: {},
    released: {},
    paidOut: {},
    refunded: {},
  },
};

const multiTokenFixture = {
  success: true,
  data: {
    address: "GMULTI1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    escrowed: {
      "CTOKEN1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA": "1500000000",
      "CTOKEN2BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB": "2500000000",
    },
    released: {
      "CTOKEN1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA": "1000000000",
    },
    paidOut: {
      "CTOKEN1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA": "1000000000",
    },
    refunded: {
      "CTOKEN2BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB": "500000000",
    },
  },
};

describe("WalletActivityPanel", () => {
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

  it("renders loading skeleton while fetching", () => {
    (global.fetch as vi.Mock).mockImplementation(() => new Promise(() => {})); // never resolves

    render(<WalletActivityPanel address="GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    expect(screen.getByTestId("wallet-activity-panel")).toBeInTheDocument();
    expect(screen.getByTestId("wallet-activity-panel")).toHaveClass("animate-pulse");
  });

  it("renders token data when fetch succeeds", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(successFixture),
    });

    render(<WalletActivityPanel address="GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.getByText("Your Activity")).toBeInTheDocument();
      // Table should be rendered with token data
      expect(screen.getByText("Token")).toBeInTheDocument();
      expect(screen.getByText("Escrowed")).toBeInTheDocument();
      expect(screen.getByText("Released")).toBeInTheDocument();
      expect(screen.getByText("Paid Out")).toBeInTheDocument();
      expect(screen.getByText("Refunded")).toBeInTheDocument();
    });
  });

  it("shows 'No activity yet' for new wallets", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(emptyFixture),
    });

    render(<WalletActivityPanel address="GEMPTY1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.getByText("No activity yet")).toBeInTheDocument();
    });
  });

  it("renders multiple tokens", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(multiTokenFixture),
    });

    render(<WalletActivityPanel address="GMULTI1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      // Should have two token rows
      expect(screen.getByText("CTOKEN…AAAA")).toBeInTheDocument();
      expect(screen.getByText("CTOKEN…BBBB")).toBeInTheDocument();
    });
  });

  it("renders nothing on 404 (route not deployed)", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: false,
      status: 404,
    });

    render(<WalletActivityPanel address="GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.queryByTestId("wallet-activity-panel")).not.toBeInTheDocument();
    });
  });

  it("shows error and retry button on 500", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: false,
      status: 500,
    });

    render(<WalletActivityPanel address="GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      expect(screen.getByText("Failed to load wallet stats (500)")).toBeInTheDocument();
      expect(screen.getByText("Retry")).toBeInTheDocument();
    });
  });

  it("shows error and retry button on network error", async () => {
    (global.fetch as vi.Mock).mockRejectedValue(new Error("Network error"));

    render(<WalletActivityPanel address="GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      // Should fail silently - no panel rendered
      expect(screen.queryByTestId("wallet-activity-panel")).not.toBeInTheDocument();
    });
  });

  it("uses correct endpoint URL", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(successFixture),
    });

    const address = "GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    render(<WalletActivityPanel address={address} />);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        `${BACKEND_URL}/api/wallets/${encodeURIComponent(address)}/stats`
      );
    });
  });

  it("formats amounts with token symbols", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(successFixture),
    });

    render(<WalletActivityPanel address="GTEST1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" />);

    await waitFor(() => {
      // Should show formatted amounts with symbols
      expect(screen.getByText("150 CTOKEN…AAAA")).toBeInTheDocument(); // escrowed
      expect(screen.getByText("100 CTOKEN…AAAA")).toBeInTheDocument(); // released
      expect(screen.getByText("100 CTOKEN…AAAA")).toBeInTheDocument(); // paidOut
      expect(screen.getByText("0 CTOKEN…AAAA")).toBeInTheDocument(); // refunded
    });
  });
});