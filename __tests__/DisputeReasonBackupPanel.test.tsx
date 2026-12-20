import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import DisputeReasonBackupPanel from "@/app/components/DisputeReasonBackupPanel";
import { buildDisputeReasonBackupText, disputeReasonBackupFilename } from "@/app/components/DisputeReasonBackupPanel";
import { useToast } from "@/app/context/ToastContext";

vi.mock("@/app/context/ToastContext", () => ({
  useToast: vi.fn(),
}));

const mockShowToast = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  mockShowToast.mockClear();
  vi.mocked(useToast).mockReturnValue({
    showToast: mockShowToast,
    hideToast: vi.fn(),
    toasts: [],
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const defaultProps = {
  disputeReason: "The freelancer did not deliver the agreed work on time.",
  hash: "a1b2c3d4e5f6",
  onDismiss: vi.fn(),
};

describe("DisputeReasonBackupPanel", () => {
  it("shows the backup text built by buildDisputeReasonBackupText and the hash", () => {
    render(<DisputeReasonBackupPanel {...defaultProps} />);

    expect(
      screen.getByTestId("dispute-reason-backup-text"),
    ).toHaveTextContent(defaultProps.disputeReason);
    expect(screen.getByTestId("dispute-reason-backup-hash")).toHaveTextContent(
      defaultProps.hash,
    );
  });

  it("calls buildDisputeReasonBackupText with reason and hash", () => {
    render(<DisputeReasonBackupPanel {...defaultProps} />);

    expect(screen.getByTestId("dispute-reason-backup-text").textContent).toBe(
      buildDisputeReasonBackupText(defaultProps.disputeReason, defaultProps.hash),
    );
  });

  it("copies text to clipboard and shows success toast", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
      ...navigator,
      clipboard: { writeText },
    });

    render(<DisputeReasonBackupPanel {...defaultProps} />);

    fireEvent.click(screen.getByTestId("dispute-reason-backup-copy"));

    await vi.waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        buildDisputeReasonBackupText(defaultProps.disputeReason, defaultProps.hash),
      );
      expect(mockShowToast).toHaveBeenCalledWith(
        "Dispute reason copied to clipboard.",
        "success",
      );
    });
  });

  it("shows error toast when writeText rejects", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("clipboard denied"));
    vi.stubGlobal("navigator", {
      ...navigator,
      clipboard: { writeText },
    });

    render(<DisputeReasonBackupPanel {...defaultProps} />);

    fireEvent.click(screen.getByTestId("dispute-reason-backup-copy"));

    await vi.waitFor(() => {
      expect(mockShowToast).toHaveBeenCalledWith(
        "Failed to copy dispute reason to clipboard.",
        "error",
      );
    });
  });

  it("download creates a Blob, clicks anchor named by filename, and revokes URL", () => {
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("mock-object-url");
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL");

    render(<DisputeReasonBackupPanel {...defaultProps} />);

    fireEvent.click(screen.getByTestId("dispute-reason-backup-download"));

    expect(createObjectURL).toHaveBeenCalled();
    const blobArg = createObjectURL.mock.calls[0][0];
    expect(blobArg).toBeInstanceOf(Blob);
    expect((blobArg as Blob).text()).resolves.toBe(
      buildDisputeReasonBackupText(defaultProps.disputeReason, defaultProps.hash),
    );
    expect(revokeObjectURL).toHaveBeenCalledWith("mock-object-url");
  });

  it("Done calls onDismiss", () => {
    const onDismiss = vi.fn();
    render(<DisputeReasonBackupPanel {...defaultProps} onDismiss={onDismiss} />);

    fireEvent.click(screen.getByTestId("dispute-reason-backup-done"));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
