// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BatchApproveModal from "@/app/components/BatchApproveModal";
import type { BatchMilestone } from "@/app/lib/batch_approval";

const MILESTONES: BatchMilestone[] = [
  { index: 0, amount: "10000000", status: "Delivered" },
  { index: 1, amount: "20000000", status: "Delivered" },
  { index: 2, amount: "30000000", status: "Delivered" },
];
const TOTAL = "60000000";

describe("BatchApproveModal (#1054)", () => {
  let onClose: () => void;
  let onConfirm: () => void;

  beforeEach(() => {
    onClose = vi.fn<() => void>();
    onConfirm = vi.fn<() => void>();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders when isOpen is true", () => {
    render(
      <BatchApproveModal
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        milestones={MILESTONES}
        totalStroops={TOTAL}
      />
    );
    expect(screen.getByRole("dialog", { name: /confirm batch approval/i })).toBeInTheDocument();
  });

  it("does not render when isOpen is false", () => {
    render(
      <BatchApproveModal
        isOpen={false}
        onClose={onClose}
        onConfirm={onConfirm}
        milestones={MILESTONES}
        totalStroops={TOTAL}
      />
    );
    expect(
      screen.queryByRole("dialog", { name: /confirm batch approval/i })
    ).not.toBeInTheDocument();
  });

  it("calls onClose when Cancel is clicked", () => {
    render(
      <BatchApproveModal
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        milestones={MILESTONES}
        totalStroops={TOTAL}
      />
    );
    fireEvent.click(screen.getByTestId("batch-approve-modal-cancel"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onConfirm when Approve all is clicked", () => {
    render(
      <BatchApproveModal
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        milestones={MILESTONES}
        totalStroops={TOTAL}
      />
    );
    fireEvent.click(screen.getByTestId("batch-approve-modal-confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("disables buttons while isConfirming", () => {
    render(
      <BatchApproveModal
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        milestones={MILESTONES}
        totalStroops={TOTAL}
        isConfirming={true}
      />
    );
    expect(screen.getByTestId("batch-approve-modal-cancel")).toBeDisabled();
    expect(screen.getByTestId("batch-approve-modal-confirm")).toBeDisabled();
  });

  it("calls onClose when Escape is pressed", async () => {
    const user = userEvent.setup();
    render(
      <BatchApproveModal
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        milestones={MILESTONES}
        totalStroops={TOTAL}
      />
    );
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not call onClose on Escape while isConfirming", async () => {
    const user = userEvent.setup();
    render(
      <BatchApproveModal
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        milestones={MILESTONES}
        totalStroops={TOTAL}
        isConfirming={true}
      />
    );
    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("Tab cycles focus within the dialog", async () => {
    const user = userEvent.setup();
    render(
      <BatchApproveModal
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        milestones={MILESTONES}
        totalStroops={TOTAL}
      />
    );
    const dialog = screen.getByRole("dialog");

    for (let i = 0; i < 4; i++) {
      await user.tab();
      if (document.activeElement) {
        expect(dialog.contains(document.activeElement)).toBe(true);
      }
    }
  });
});
