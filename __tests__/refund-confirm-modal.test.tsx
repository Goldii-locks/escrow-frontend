// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RefundConfirmModal from "@/app/components/RefundConfirmModal";

describe("RefundConfirmModal", () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    onConfirm: vi.fn(),
    action: "withdraw_unaccepted" as const,
    amountStroops: "10000000",
    decimals: 7,
    symbol: "XLM",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the modal when isOpen is true", () => {
    render(<RefundConfirmModal {...defaultProps} />);
    expect(
      screen.getByRole("dialog", { name: /confirm withdraw unaccepted/i })
    ).toBeInTheDocument();
  });

  it("does not render when isOpen is false", () => {
    render(<RefundConfirmModal {...defaultProps} isOpen={false} />);
    expect(
      screen.queryByRole("dialog", { name: /confirm withdraw unaccepted/i })
    ).not.toBeInTheDocument();
  });

  it("renders the withdraw_unaccepted title", () => {
    render(<RefundConfirmModal {...defaultProps} action="withdraw_unaccepted" />);
    expect(screen.getByTestId("refund-confirm-modal-title")).toHaveTextContent(
      /confirm withdraw unaccepted/i
    );
  });

  it("renders the reclaim_overdue title", () => {
    render(<RefundConfirmModal {...defaultProps} action="reclaim_overdue" />);
    expect(screen.getByTestId("refund-confirm-modal-title")).toHaveTextContent(
      /confirm reclaim overdue/i
    );
  });

  it("shows the amount in human-readable token units", () => {
    render(<RefundConfirmModal {...defaultProps} amountStroops="10000000" />);
    expect(screen.getByTestId("refund-confirm-modal-amount")).toHaveTextContent("1 XLM");
  });

  it("renders Cancel and Confirm buttons", () => {
    render(<RefundConfirmModal {...defaultProps} />);
    expect(screen.getByRole("button", { name: /cancel/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /withdraw funds/i })).toBeInTheDocument();
  });

  it("calls onClose when Cancel is clicked", () => {
    render(<RefundConfirmModal {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
    expect(defaultProps.onConfirm).not.toHaveBeenCalled();
  });

  it("calls onConfirm when Confirm is clicked", () => {
    render(<RefundConfirmModal {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: /withdraw funds/i }));
    expect(defaultProps.onConfirm).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).not.toHaveBeenCalled();
  });

  it("disables Confirm while confirming", () => {
    render(<RefundConfirmModal {...defaultProps} isConfirming={true} />);
    expect(screen.getByRole("button", { name: /submitting…/i })).toBeDisabled();
  });

  it("renders the reclaim_overdue confirm label", () => {
    render(<RefundConfirmModal {...defaultProps} action="reclaim_overdue" />);
    expect(screen.getByRole("button", { name: /reclaim funds/i })).toBeInTheDocument();
  });

  // Issue #1051: the dialog must be operable by keyboard alone.
  describe("keyboard interaction (issue #1051)", () => {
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
            Open refund modal
          </button>
          <RefundConfirmModal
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
      const opener = screen.getByRole("button", { name: /open refund modal/i });
      await user.click(opener);

      const dialog = screen.getByRole("dialog", { name: /confirm withdraw unaccepted/i });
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
      render(<RefundConfirmModal {...defaultProps} isConfirming={true} />);
      await user.keyboard("{Escape}");
      expect(defaultProps.onClose).not.toHaveBeenCalled();
      expect(
        screen.getByRole("dialog", { name: /confirm withdraw unaccepted/i })
      ).toBeInTheDocument();
    });

    it("keeps Tab and Shift+Tab cycling inside the dialog", async () => {
      const user = userEvent.setup();
      render(<RefundConfirmModal {...defaultProps} />);
      const cancel = screen.getByRole("button", { name: /cancel/i });
      const confirm = screen.getByRole("button", { name: /withdraw funds/i });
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
