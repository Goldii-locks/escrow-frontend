import { describe, it, expect, vi, beforeEach, afterEach, waitFor } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ArbiterPickerModal } from "@/app/components/ArbiterPickerModal";
import { BACKEND_URL } from "@/app/lib/transactions";

// Test fixture
const arbitersFixture = {
  success: true,
  data: {
    arbiters: [
      {
        address: "GARBITER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        jobs: 5,
        disputesRaised: 2,
        disputesResolved: 2,
        splits: 1,
        lastActiveAt: 1765700000,
      },
      {
        address: "GARBITER2BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
        jobs: 10,
        disputesRaised: 1,
        disputesResolved: 1,
        splits: 0,
        lastActiveAt: 1765600000,
      },
      {
        address: "GARBITER3CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC",
        jobs: 0,
        disputesRaised: 0,
        disputesResolved: 0,
        splits: 0,
        lastActiveAt: 1765500000,
      },
    ],
    nextCursor: null,
  },
};

const emptyFixture = {
  success: true,
  data: {
    arbiters: [],
    nextCursor: null,
  },
};

describe("ArbiterPickerModal", () => {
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

  const renderModal = (overrides = {}) => {
    return render(
      <ArbiterPickerModal
        isOpen={true}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        currentArbiter=""
        clientAddress="GCLIENT1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
        freelancerAddress="GFREELANCER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
        arbiterError=""
        {...overrides}
      />
    );
  };

  it("renders nothing when isOpen is false", () => {
    const { queryByRole } = render(
      <ArbiterPickerModal
        isOpen={false}
        onClose={vi.fn()}
        onSelect={vi.fn()}
        currentArbiter=""
        clientAddress="GCLIENT1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
        freelancerAddress="GFREELANCER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
        arbiterError=""
      />
    );
    expect(queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows loading skeleton while fetching", () => {
    (global.fetch as vi.Mock).mockImplementation(() => new Promise(() => {}));

    renderModal();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Choose Arbiter from Directory")).toBeInTheDocument();
    expect(screen.getByText(/Loading arbiters/)).toBeInTheDocument();
  });

  it("renders arbiter list when fetch succeeds", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    renderModal();

    await waitFor(() => {
      expect(screen.getByText("GARBITER…AAAA")).toBeInTheDocument();
      expect(screen.getByText("GARBITER…BBBB")).toBeInTheDocument();
      expect(screen.getByText("GARBITER…CCCC")).toBeInTheDocument();
    });
  });

  it("shows current arbiter badge", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    renderModal({ currentArbiter: "GARBITER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" });

    await waitFor(() => {
      expect(screen.getByText("Current")).toBeInTheDocument();
    });
  });

  it("disables client's own address", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    renderModal({
      clientAddress: "GARBITER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    });

    await waitFor(() => {
      const button = screen.getByText("GARBITER…AAAA").closest("button");
      expect(button).toBeDisabled();
      expect(screen.getByText("Your address")).toBeInTheDocument();
    });
  });

  it("disables freelancer's own address", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    renderModal({
      freelancerAddress: "GARBITER2BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    });

    await waitFor(() => {
      const button = screen.getByText("GARBITER…BBBB").closest("button");
      expect(button).toBeDisabled();
      expect(screen.getByText("Your address")).toBeInTheDocument();
    });
  });

  it("calls onSelect when arbiter is clicked", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    const onSelect = vi.fn();
    const onClose = vi.fn();

    renderModal({ onSelect, onClose });

    await waitFor(() => {
      fireEvent.click(screen.getByText("GARBITER…AAAA"));
    });

    expect(onSelect).toHaveBeenCalledWith("GARBITER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    expect(onClose).toHaveBeenCalled();
  });

  it("closes on Escape key", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    const onClose = vi.fn();
    renderModal({ onClose });

    await waitFor(() => {
      fireEvent.keyDown(document, { key: "Escape" });
    });

    expect(onClose).toHaveBeenCalled();
  });

  it("navigates with arrow keys", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    renderModal();

    await waitFor(() => {
      const firstButton = screen.getByText("GARBITER…AAAA").closest("button");
      expect(firstButton).toHaveFocus();
    });

    fireEvent.keyDown(document, { key: "ArrowDown" });
    await waitFor(() => {
      expect(screen.getByText("GARBITER…BBBB").closest("button")).toHaveFocus();
    });

    fireEvent.keyDown(document, { key: "ArrowDown" });
    await waitFor(() => {
      expect(screen.getByText("GARBITER…CCCC").closest("button")).toHaveFocus();
    });

    fireEvent.keyDown(document, { key: "ArrowUp" });
    await waitFor(() => {
      expect(screen.getByText("GARBITER…BBBB").closest("button")).toHaveFocus();
    });
  });

  it("selects with Enter key", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    const onSelect = vi.fn();
    const onClose = vi.fn();
    renderModal({ onSelect, onClose });

    await waitFor(() => {
      fireEvent.keyDown(document, { key: "Enter" });
    });

    expect(onSelect).toHaveBeenCalledWith("GARBITER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    expect(onClose).toHaveBeenCalled();
  });

  it("selects with Space key", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    const onSelect = vi.fn();
    const onClose = vi.fn();
    renderModal({ onSelect, onClose });

    await waitFor(() => {
      fireEvent.keyDown(document, { key: " " });
    });

    expect(onSelect).toHaveBeenCalledWith("GARBITER1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows error state on fetch failure", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: false,
      status: 500,
    });

    renderModal();

    await waitFor(() => {
      expect(screen.getByText("Failed to load arbiters (500)")).toBeInTheDocument();
      expect(screen.getByText("You can still enter an arbiter address manually.")).toBeInTheDocument();
    });
  });

  it("shows empty state when no arbiters", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(emptyFixture),
    });

    renderModal();

    await waitFor(() => {
      expect(screen.getByText("No arbiters found in the directory.")).toBeInTheDocument();
    });
  });

  it("shows 404 error", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: false,
      status: 404,
    });

    renderModal();

    await waitFor(() => {
      expect(screen.getByText("Arbiter directory not available")).toBeInTheDocument();
    });
  });

  it("uses correct endpoint URL", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    renderModal();

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(`${BACKEND_URL}/api/arbiters?limit=50`);
    });
  });

  it("shows splits count when > 0", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    renderModal();

    await waitFor(() => {
      expect(screen.getByText("Splits: 1")).toBeInTheDocument();
    });
  });

  it("does not show splits when 0", async () => {
    (global.fetch as vi.Mock).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(arbitersFixture),
    });

    renderModal();

    await waitFor(() => {
      // GARBITER2 has splits: 0, GARBITER3 has splits: 0
      // The "Splits" text should not appear for them
      const splitsText = screen.queryByText("Splits: 0");
      expect(splitsText).not.toBeInTheDocument();
    });
  });
});