import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import RefundConfirmModal from "@/app/components/RefundConfirmModal";

describe("RefundConfirmModal", () => {
  it("renders nothing when isOpen is false", () => {
    const { container } = render(
      <RefundConfirmModal
        isOpen={false}
        action="withdraw_unaccepted"
        amountStroops="10000000"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it("shows withdraw_unaccepted title, note and button label", () => {
    render(
      <RefundConfirmModal
        isOpen
        action="withdraw_unaccepted"
        amountStroops="10000000"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId("refund-confirm-modal-title")).toHaveTextContent(
      "Confirm Withdraw Unaccepted"
    );
    expect(screen.getByTestId("refund-confirm-modal-note")).toHaveTextContent(
      /has not accepted within 7 days/i
    );
    expect(screen.getByTestId("refund-confirm-modal-confirm")).toHaveTextContent("Withdraw Funds");
  });

  it("shows reclaim_overdue title, note and button label", () => {
    render(
      <RefundConfirmModal
        isOpen
        action="reclaim_overdue"
        amountStroops="10000000"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId("refund-confirm-modal-title")).toHaveTextContent(
      "Confirm Reclaim Overdue"
    );
    expect(screen.getByTestId("refund-confirm-modal-note")).toHaveTextContent(
      /overdue, undelivered milestone/i
    );
    expect(screen.getByTestId("refund-confirm-modal-confirm")).toHaveTextContent("Reclaim Funds");
  });

  it("formats the amount with given decimals and symbol", () => {
    render(
      <RefundConfirmModal
        isOpen
        action="withdraw_unaccepted"
        amountStroops="123456789"
        decimals={2}
        symbol="USDC"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId("refund-confirm-modal-amount")).toHaveTextContent(
      "1,234,567.89 USDC"
    );
  });

  it("uses default decimals and symbol when omitted", () => {
    render(
      <RefundConfirmModal
        isOpen
        action="withdraw_unaccepted"
        amountStroops="10000000"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId("refund-confirm-modal-amount")).toHaveTextContent("1 XLM");
  });

  it("disables cancel and confirm and shows spinner while isConfirming", () => {
    render(
      <RefundConfirmModal
        isOpen
        action="withdraw_unaccepted"
        amountStroops="10000000"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
        isConfirming
      />
    );

    expect(screen.getByTestId("refund-confirm-modal-cancel")).toBeDisabled();
    expect(screen.getByTestId("refund-confirm-modal-confirm")).toBeDisabled();
    expect(screen.getByTestId("button-spinner")).toBeInTheDocument();
  });

  it("calls onConfirm when confirm button is clicked", () => {
    const onConfirm = vi.fn();
    render(
      <RefundConfirmModal
        isOpen
        action="withdraw_unaccepted"
        amountStroops="10000000"
        onConfirm={onConfirm}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId("refund-confirm-modal-confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when cancel button is clicked", () => {
    const onClose = vi.fn();
    render(
      <RefundConfirmModal
        isOpen
        action="withdraw_unaccepted"
        amountStroops="10000000"
        onConfirm={vi.fn()}
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByTestId("refund-confirm-modal-cancel"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
