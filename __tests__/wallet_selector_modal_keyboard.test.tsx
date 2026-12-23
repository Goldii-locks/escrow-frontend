// @vitest-environment jsdom
/**
 * Keyboard and focus-management tests for WalletSelectorModal (#1057).
 *
 * Covers:
 *   - Escape closes the dialog when idle.
 *   - Escape is ignored while a wallet operation is in flight.
 *   - Focus enters the dialog on open.
 *   - Focus returns to the opener on close.
 *   - Tab and Shift+Tab cycle inside the dialog.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WalletSelectorModal from "@/app/components/WalletSelectorModal";

vi.mock("@/app/context/ToastContext", () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock("@/app/context/WalletContext", () => ({
  SUPPORTED_WALLETS: [{ id: "freighter", label: "Freighter" }],
}));

const defaultProps = {
  isOpen: true,
  onClose: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("WalletSelectorModal — Escape key (#1057)", () => {
  it("calls onClose when Escape is pressed and the modal is idle", async () => {
    const user = userEvent.setup();
    render(<WalletSelectorModal {...defaultProps} />);
    await user.keyboard("{Escape}");
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it("does not call onClose when Escape is pressed while isLoading is true", async () => {
    const user = userEvent.setup();
    render(<WalletSelectorModal {...defaultProps} isLoading={true} />);
    await user.keyboard("{Escape}");
    expect(defaultProps.onClose).not.toHaveBeenCalled();
  });
});

describe("WalletSelectorModal — focus management (#1057)", () => {
  it("moves focus into the dialog when it opens", async () => {
    render(<WalletSelectorModal {...defaultProps} />);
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

    const { rerender } = render(<WalletSelectorModal {...defaultProps} />);
    rerender(<WalletSelectorModal {...defaultProps} isOpen={false} />);

    await waitFor(() => {
      expect(document.activeElement).toBe(trigger);
    });

    document.body.removeChild(trigger);
  });
});

describe("WalletSelectorModal — Tab trap (#1057)", () => {
  it("Tab cycles focus within the dialog without leaving it", async () => {
    const user = userEvent.setup();
    render(<WalletSelectorModal {...defaultProps} />);
    const dialog = screen.getByRole("dialog");

    for (let i = 0; i < 8; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it("Shift+Tab cycles focus within the dialog without leaving it", async () => {
    const user = userEvent.setup();
    render(<WalletSelectorModal {...defaultProps} />);
    const dialog = screen.getByRole("dialog");

    for (let i = 0; i < 8; i++) {
      await user.tab({ shift: true });
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });
});
