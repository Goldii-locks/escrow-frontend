// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "@/app/(app)/dashboard/page";
import { wrapFetchWithJobDetails } from "@/__tests__/helpers/job_details_fetch";

const mockUseWallet = vi.fn();
const mockSubmit = vi.fn();
const mockShowToast = vi.fn();
const mockStoreDeliverable = vi.fn();
const mockReportClientError = vi.fn();

vi.mock("@/app/context/WalletContext", () => ({
  useWallet: () => mockUseWallet(),
}));

vi.mock("@/app/context/ToastContext", () => ({
  useToast: () => ({ showToast: mockShowToast, toasts: [], hideToast: vi.fn() }),
}));

vi.mock("@/app/components/Navbar", () => ({ default: () => <div data-testid="navbar" /> }));
vi.mock("@/app/components/MilestoneCard", () => ({
  default: ({ onMarkDelivered }: { onMarkDelivered?: (index: number) => void }) => (
    <button onClick={() => onMarkDelivered?.(0)}>Mark delivered</button>
  ),
}));

vi.mock("@/app/hooks/useActionStates", () => ({
  useActionStates: () => ({
    getState: () => ({ phase: "idle", error: null, txHash: null }),
    isPending: () => false,
    setPhase: vi.fn(),
    setError: vi.fn(),
    setTxHash: vi.fn(),
  }),
}));

vi.mock("@/app/lib/transactions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/transactions")>()),
  submitContractTransaction: (...args: unknown[]) => mockSubmit(...args),
}));

vi.mock("@/app/lib/deliverable_store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/deliverable_store")>()),
  storeDeliverable: (...args: unknown[]) => mockStoreDeliverable(...args),
}));

vi.mock("@/app/lib/errorReporter", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/errorReporter")>()),
  reportClientError: (...args: unknown[]) => mockReportClientError(...args),
}));

const CLIENT = "GCLIENTADDRESS1234567890123456789012345678901234";
// Each escrow created through the factory is its own contract.
const JOB_CONTRACT = "C" + "J".repeat(55);

describe("Dashboard actions target the job's own contract", () => {
  const registerPendingAction = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockSubmit.mockResolvedValue("tx-hash");
    mockStoreDeliverable.mockResolvedValue(true);
    mockUseWallet.mockReturnValue({
      address: CLIENT,
      signTransaction: vi.fn(),
      registerPendingAction,
    });
    const job = {
      id: JOB_CONTRACT,
      client: CLIENT,
      freelancer: "GFREELANCERADDRESS12345678901234567890123456",
      arbiter: "GARBITERADDRESS12345678901234567890123456789012",
      funded: false,
      milestones: [{ index: 0, amount: "250000000", status: "Pending" }],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ success: true, data: [job], page: 1, limit: 5, total: 1 }),
      })
    );
    wrapFetchWithJobDetails();
  });

  it("funds through the job's contract, not the configured CONTRACT_ID", async () => {
    render(<Dashboard />);

    const expand = await screen.findByRole("button", { name: /Job #CJJJJJJJ/ });
    if (expand.getAttribute("aria-expanded") !== "true") fireEvent.click(expand);
    fireEvent.click(await screen.findByRole("button", { name: "Fund escrow" }));

    await waitFor(() => expect(mockSubmit).toHaveBeenCalled());
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ contractId: JOB_CONTRACT, method: "fund" })
    );
    // The signature-timeout retry rebuilds against the same contract.
    expect(registerPendingAction).toHaveBeenCalledWith(
      expect.objectContaining({ contractId: JOB_CONTRACT, method: "fund" })
    );
  });

  it("warns when deliverable storage fails without blocking the on-chain transaction", async () => {
    mockStoreDeliverable.mockResolvedValue(false);
    render(<Dashboard />);

    const expand = await screen.findByRole("button", { name: /Job #CJJJJJJJ/ });
    if (expand.getAttribute("aria-expanded") !== "true") fireEvent.click(expand);
    fireEvent.click(await screen.findByRole("button", { name: "Mark delivered" }));

    fireEvent.change(await screen.findByTestId("deliverable-attach-modal-note"), {
      target: { value: "Milestone delivery" },
    });
    fireEvent.click(screen.getByTestId("deliverable-attach-modal-confirm"));

    await waitFor(() => {
      expect(mockSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ contractId: JOB_CONTRACT, method: "mark_delivered_with_hash" })
      );
      expect(mockShowToast).toHaveBeenCalledWith(
        "Delivered on-chain, but the attachment could not be saved",
        "warning"
      );
    });
    expect(mockStoreDeliverable).toHaveBeenCalledWith(
      JOB_CONTRACT,
      0,
      expect.objectContaining({ note: "Milestone delivery" })
    );
    expect(mockReportClientError).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "api",
        message: expect.stringContaining(`contract ${JOB_CONTRACT}, milestone 0`),
      })
    );
  });
});
