// @vitest-environment jsdom
/**
 * Keyboard and focus-management tests for DisputeRaiseModal (#1055).
 *
 * Covers:
 *   - Escape closes the dialog when idle.
 *   - Escape is ignored while the action is in flight.
 *   - Focus enters the dialog on open.
 *   - Focus returns to the opener on close.
 *   - Tab and Shift+Tab cycle inside the dialog.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DisputeRaiseModal from "@/app/components/DisputeRaiseModal";

const defaultProps = {
  isOpen: true,
  onClose: vi.fn(),
  onSubmit: vi.fn(),
  milestoneIndex: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("DisputeRaiseModal — Escape key (#1055)", () => {
  it("calls onClose when Escape is pressed and the modal is idle", async () => {
    const user = userEvent.setup();
    render(<DisputeRaiseModal {...defaultProps} />);
    await user.keyboard("{Escape}");
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it("does not call onClose when Escape is pressed while loading", async () => {
    const user = userEvent.setup();
    render(<DisputeRaiseModal {...defaultProps} isLoading={true} />);
    await user.keyboard("{Escape}");
    expect(defaultProps.onClose).not.toHaveBeenCalled();
  });

  it("does not call onClose when Escape is pressed while submitting", async () => {
    const user = userEvent.setup();
    render(<DisputeRaiseModal {...defaultProps} isSubmitting={true} />);
    await user.keyboard("{Escape}");
    expect(defaultProps.onClose).not.toHaveBeenCalled();
  });
});

describe("DisputeRaiseModal — focus management (#1055)", () => {
  it("moves focus into the dialog when it opens", async () => {
    render(<DisputeRaiseModal {...defaultProps} />);
    const dialog = screen.getByRole("dialog");
    await waitFor(() => {
      expect(dialog.contains(document.activeElement)).toBe(true);
    });
  });

  it("returns focus to the opener when the dialog closes", async () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Open";
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const { rerender } = render(<DisputeRaiseModal {...defaultProps} />);
    // Close the modal.
    rerender(<DisputeRaiseModal {...defaultProps} isOpen={false} />);

    await waitFor(() => {
      expect(document.activeElement).toBe(trigger);
    });

    document.body.removeChild(trigger);
  });
});

describe("DisputeRaiseModal — Tab trap (#1055)", () => {
  it("Tab cycles focus within the dialog without leaving it", async () => {
    const user = userEvent.setup();
    render(<DisputeRaiseModal {...defaultProps} />);
    const dialog = screen.getByRole("dialog");

    // Press Tab multiple times — focus must stay inside.
    for (let i = 0; i < 10; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it("Shift+Tab cycles focus within the dialog without leaving it", async () => {
    const user = userEvent.setup();
    render(<DisputeRaiseModal {...defaultProps} />);
    const dialog = screen.getByRole("dialog");

    for (let i = 0; i < 10; i++) {
      await user.tab({ shift: true });
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });
});
