import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ReleaseConfirmModal from "@/app/components/ReleaseConfirmModal";

describe("ReleaseConfirmModal", () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    onConfirm: vi.fn(),
    action: "approve" as const,
    amountStroops: "10000000",
    decimals: 7,
    symbol: "XLM",
    recipientAddress: "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the modal when isOpen is true", () => {
    render(<ReleaseConfirmModal {...defaultProps} />);
    expect(screen.getByRole("dialog", { name: /confirm approve & release/i })).toBeInTheDocument();
  });

  it("does not render when isOpen is false", () => {
    render(<ReleaseConfirmModal {...defaultProps} isOpen={false} />);
    expect(
      screen.queryByRole("dialog", { name: /confirm approve & release/i })
    ).not.toBeInTheDocument();
  });

  it("renders the approve title", () => {
    render(<ReleaseConfirmModal {...defaultProps} action="approve" />);
    expect(screen.getByTestId("release-confirm-modal-title")).toHaveTextContent(
      /confirm approve & release/i
    );
  });

  it("renders the partial release title", () => {
    render(<ReleaseConfirmModal {...defaultProps} action="partial-release" />);
    expect(screen.getByTestId("release-confirm-modal-title")).toHaveTextContent(
      /confirm partial release/i
    );
  });

  it("shows the amount in human-readable token units", () => {
    // 10000000 stroops with 7 decimals = 1 XLM
    render(<ReleaseConfirmModal {...defaultProps} amountStroops="10000000" />);
    expect(screen.getByTestId("release-confirm-modal-amount")).toHaveTextContent("1 XLM");
  });

  it("shows the recipient's short address", () => {
    render(<ReleaseConfirmModal {...defaultProps} />);
    expect(screen.getByTestId("release-confirm-modal-recipient")).toHaveTextContent("GAAA...AAAA");
  });

  it("shows the remaining balance after release", () => {
    render(
      <ReleaseConfirmModal
        {...defaultProps}
        amountStroops="40000000"
        remainingBalanceStroops="60000000"
      />
    );
    expect(screen.getByTestId("release-confirm-modal-remaining")).toHaveTextContent("6 XLM");
  });

  it("shows the irreversibility warning", () => {
    render(<ReleaseConfirmModal {...defaultProps} />);
    expect(screen.getByTestId("release-confirm-modal-warning")).toHaveTextContent(
      /cannot be undone/i
    );
  });

  it("renders Cancel and Confirm buttons", () => {
    render(<ReleaseConfirmModal {...defaultProps} />);
    expect(screen.getByRole("button", { name: /cancel/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /approve & release/i })).toBeInTheDocument();
  });

  it("calls onClose when Cancel is clicked", () => {
    render(<ReleaseConfirmModal {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
    expect(defaultProps.onConfirm).not.toHaveBeenCalled();
  });

  it("calls onConfirm when Confirm is clicked", () => {
    render(<ReleaseConfirmModal {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: /approve & release/i }));
    expect(defaultProps.onConfirm).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).not.toHaveBeenCalled();
  });

  it("disables Confirm while confirming", () => {
    render(<ReleaseConfirmModal {...defaultProps} isConfirming={true} />);
    expect(screen.getByRole("button", { name: /releasing…/i })).toBeDisabled();
  });

  it("renders the partial release confirm label", () => {
    render(<ReleaseConfirmModal {...defaultProps} action="partial-release" />);
    expect(screen.getByRole("button", { name: /release amount/i })).toBeInTheDocument();
  });

  // Issue #1050: the dialog must be operable by keyboard alone.
  describe("keyboard interaction (issue #1050)", () => {
    /**
     * Reproduces the dashboard wiring: a trigger button opens the modal and
     * the close handler unmounts it, so focus can be tracked across the
     * open/close cycle.
     */
    function ModalFlowHarness({ isConfirming = false }: { isConfirming?: boolean }) {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open release modal
          </button>
          <ReleaseConfirmModal
            {...defaultProps}
            isOpen={open}
            isConfirming={isConfirming}
            onClose={() => setOpen(false)}
          />
        </>
      );
    }

    it("focuses the dialog on open, closes on Escape, and restores focus to the opener", async () => {
      const user = userEvent.setup();
      render(<ModalFlowHarness />);
      const opener = screen.getByRole("button", { name: /open release modal/i });
      await user.click(opener);

      const dialog = screen.getByRole("dialog", { name: /confirm approve & release/i });
      expect(dialog).toBeInTheDocument();
      // Focus moved into the dialog (onto its first control).
      expect(dialog.contains(document.activeElement)).toBe(true);

      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      // Focus was returned to the element that opened the dialog.
      expect(document.activeElement).toBe(opener);
    });

    it("ignores Escape while the confirm action is in flight", async () => {
      const user = userEvent.setup();
      render(<ReleaseConfirmModal {...defaultProps} isConfirming={true} />);
      await user.keyboard("{Escape}");
      expect(defaultProps.onClose).not.toHaveBeenCalled();
      expect(
        screen.getByRole("dialog", { name: /confirm approve & release/i })
      ).toBeInTheDocument();
    });

    it("keeps Tab and Shift+Tab cycling inside the dialog", async () => {
      const user = userEvent.setup();
      render(<ReleaseConfirmModal {...defaultProps} />);
      const cancel = screen.getByRole("button", { name: /cancel/i });
      const confirm = screen.getByRole("button", { name: /approve & release/i });
      // Initial focus landed on the first control.
      expect(document.activeElement).toBe(cancel);

      await user.tab();
      expect(document.activeElement).toBe(confirm);
      // Tab from the last control wraps back to the first instead of escaping.
      await user.tab();
      expect(document.activeElement).toBe(cancel);
      // Shift+Tab from the first control wraps forward to the last.
      await user.tab({ shift: true });
      expect(document.activeElement).toBe(confirm);
    });
  });
});
