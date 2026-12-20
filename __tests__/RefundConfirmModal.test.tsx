import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import RefundConfirmModal from "@/app/components/RefundConfirmModal";

describe("RefundConfirmModal", () => {
  it("renders nothing when isOpen is false", () => {
    const { container } = render(
      <RefundConfirmModal
        isOpen={false}
        type="withdraw_unaccepted"
        amount="10000000"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("shows withdraw_unaccepted title, note and button label", () => {
    render(
      <RefundConfirmModal
        isOpen
        type="withdraw_unaccepted"
        amount="10000000"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByTestId("refund-confirm-modal-title")).toHaveTextContent(
      "Withdraw Unaccepted Funds",
    );
    expect(screen.getByTestId("refund-confirm-modal-note")).toHaveTextContent(
      /freelancer has not accepted/i,
    );
    expect(screen.getByTestId("refund-confirm-modal-confirm")).toHaveTextContent(
      "Withdraw Funds",
    );
  });

  it("shows reclaim_overdue title, note and button label", () => {
    render(
      <RefundConfirmModal
        isOpen
        type="reclaim_overdue"
        amount="10000000"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByTestId("refund-confirm-modal-title")).toHaveTextContent(
      "Reclaim Overdue Milestone",
    );
    expect(screen.getByTestId("refund-confirm-modal-note")).toHaveTextContent(
      /past the grace period/i,
    );
    expect(screen.getByTestId("refund-confirm-modal-confirm")).toHaveTextContent(
      "Reclaim Funds",
    );
  });

  it("formats the amount with given decimals and symbol", () => {
    render(
      <RefundConfirmModal
        isOpen
        type="withdraw_unaccepted"
        amount="123456789"
        decimals={2}
        symbol="USDC"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByTestId("refund-confirm-modal-amount")).toHaveTextContent(
      "1234567.89 USDC",
    );
  });

  it("uses default decimals and symbol when omitted", () => {
    render(
      <RefundConfirmModal
        isOpen
        type="withdraw_unaccepted"
        amount="10000000"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByTestId("refund-confirm-modal-amount")).toHaveTextContent(
      "1.0000000 XLM",
    );
  });

  it("disables cancel and confirm and shows spinner while isConfirming", () => {
    render(
      <RefundConfirmModal
        isOpen
        type="withdraw_unaccepted"
        amount="10000000"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        isConfirming
      />,
    );

    expect(
      screen.getByTestId("refund-confirm-modal-cancel"),
    ).toBeDisabled();
    expect(
      screen.getByTestId("refund-confirm-modal-confirm"),
    ).toBeDisabled();
    expect(screen.getByTestId("button-spinner")).toBeInTheDocument();
  });

  it("calls onConfirm when confirm button is clicked", () => {
    const onConfirm = vi.fn();
    render(
      <RefundConfirmModal
        isOpen
        type="withdraw_unaccepted"
        amount="10000000"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId("refund-confirm-modal-confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when cancel button is clicked", () => {
    const onCancel = vi.fn();
    render(
      <RefundConfirmModal
        isOpen
        type="withdraw_unaccepted"
        amount="10000000"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );

    fireEvent.click(screen.getByTestId("refund-confirm-modal-cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
