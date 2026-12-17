// @vitest-environment jsdom
/**
 * Keyboard-accessibility tests for DisputeReasonBackupPanel (#1056).
 *
 * Covers:
 *   1. Escape calls onDismiss; ignored while isSaving.
 *   2. Focus enters the dialog on open; returns to the opener on close.
 *   3. Tab and Shift+Tab are trapped inside the dialog.
 */
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import DisputeReasonBackupPanel from "@/app/components/DisputeReasonBackupPanel";

// ---------------------------------------------------------------------------
// Minimal ToastContext stub so the component doesn't throw.
// ---------------------------------------------------------------------------
vi.mock("@/app/context/ToastContext", () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

// ---------------------------------------------------------------------------
// Minimal dispute_reason stubs.
// ---------------------------------------------------------------------------
vi.mock("@/app/lib/dispute_reason", () => ({
  buildDisputeReasonBackupText: (reason: string, hash: string) =>
    `Reason: ${reason}\nHash: ${hash}`,
  disputeReasonBackupFilename: (hash: string) => `dispute-${hash}.txt`,
}));

// ---------------------------------------------------------------------------
// Helper: render panel with an opener button so focus-restoration is testable.
// ---------------------------------------------------------------------------
function PanelHarness({
  onDismiss,
  isSaving = false,
}: {
  onDismiss: () => void;
  isSaving?: boolean;
}) {
  const [open, setOpen] = useState(false);

  const handleDismiss = () => {
    onDismiss();
    setOpen(false);
  };

  return (
    <>
      <button type="button" data-testid="opener" onClick={() => setOpen(true)}>
        Open panel
      </button>
      {open && (
        <DisputeReasonBackupPanel
          reason="the work was not completed"
          hash="abc123"
          onDismiss={handleDismiss}
          isSaving={isSaving}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// 1. Escape handling
// ---------------------------------------------------------------------------
describe("DisputeReasonBackupPanel — Escape key", () => {
  it("calls onDismiss when Escape is pressed", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(<PanelHarness onDismiss={onDismiss} />);

    await user.click(screen.getByTestId("opener"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("does NOT call onDismiss when Escape is pressed while isSaving", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(<PanelHarness onDismiss={onDismiss} isSaving />);

    await user.click(screen.getByTestId("opener"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(onDismiss).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 2. Focus management
// ---------------------------------------------------------------------------
describe("DisputeReasonBackupPanel — focus management", () => {
  it("moves focus to the first control inside the dialog on open", async () => {
    const user = userEvent.setup();
    render(<PanelHarness onDismiss={vi.fn()} />);

    await user.click(screen.getByTestId("opener"));

    // The first focusable control is the Download button.
    expect(screen.getByTestId("dispute-reason-backup-download")).toHaveFocus();
  });

  it("restores focus to the opener after the dialog closes via Escape", async () => {
    const user = userEvent.setup();
    render(<PanelHarness onDismiss={vi.fn()} />);

    const opener = screen.getByTestId("opener");
    await user.click(opener);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("restores focus to the opener after the dialog closes via the Done button", async () => {
    const user = userEvent.setup();
    render(<PanelHarness onDismiss={vi.fn()} />);

    const opener = screen.getByTestId("opener");
    await user.click(opener);

    await user.click(screen.getByTestId("dispute-reason-backup-dismiss"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

// ---------------------------------------------------------------------------
// 3. Focus trap
// ---------------------------------------------------------------------------
describe("DisputeReasonBackupPanel — focus trap", () => {
  let user: ReturnType<typeof userEvent.setup>;
  let onDismiss: () => void;

  beforeEach(async () => {
    user = userEvent.setup();
    onDismiss = vi.fn() as () => void;
    render(<PanelHarness onDismiss={onDismiss} />);
    await user.click(screen.getByTestId("opener"));
  });

  it("Tab from the last control wraps to the first", async () => {
    const download = screen.getByTestId("dispute-reason-backup-download");
    const copy = screen.getByTestId("dispute-reason-backup-copy");
    const dismiss = screen.getByTestId("dispute-reason-backup-dismiss");

    // Focus starts on the first (download). Tab through all three.
    expect(download).toHaveFocus();
    await user.tab();
    expect(copy).toHaveFocus();
    await user.tab();
    expect(dismiss).toHaveFocus();

    // Tab from last → wraps to first.
    await user.tab();
    expect(download).toHaveFocus();
  });

  it("Shift+Tab from the first control wraps to the last", async () => {
    const download = screen.getByTestId("dispute-reason-backup-download");
    const dismiss = screen.getByTestId("dispute-reason-backup-dismiss");

    expect(download).toHaveFocus();

    // Shift+Tab from first → wraps to last.
    await user.tab({ shift: true });
    expect(dismiss).toHaveFocus();
  });

  it("focus never leaves the dialog while tabbing", async () => {
    const dialog = screen.getByRole("dialog");
    // Tab many times; active element should always be inside the dialog.
    for (let i = 0; i < 9; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });
});
