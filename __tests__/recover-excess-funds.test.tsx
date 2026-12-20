// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecoverExcessFunds from "@/app/components/RecoverExcessFunds";
import * as sweepExcess from "@/app/lib/sweep_excess";

describe("RecoverExcessFunds — job token panel (#1046)", () => {
  const CONTRACT_ID = "CCONTRACT00000000000000000000000000000000000000000000000";
  const CLIENT = "GCLIENTADDRESS0000000000000000000000000000000000000000000";
  const JOB_TOKEN = "CTOKEN000000000000000000000000000000000000000000000000000";

  function makeProps(overrides?: object) {
    return {
      contractId: CONTRACT_ID,
      clientAddress: CLIENT,
      jobToken: JOB_TOKEN,
      jobTokenSymbol: "XLM",
      jobTokenDecimals: 7,
      onSweep: vi.fn<() => Promise<string | null>>().mockResolvedValue(null),
      getSweepState: vi.fn().mockReturnValue({ phase: "idle" }),
      isSweepPending: vi.fn().mockReturnValue(false),
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows the job panel with amount when status is available", async () => {
    vi.spyOn(sweepExcess, "previewSweepExcess").mockResolvedValue({
      status: "available",
      amount: BigInt(50_000_000),
    });
    render(<RecoverExcessFunds {...makeProps()} />);
    await waitFor(() =>
      expect(screen.getByTestId("sweep-button-job")).toBeInTheDocument()
    );
    expect(screen.getByTestId("sweep-amount-job")).toHaveTextContent("5 XLM");
  });

  it("renders nothing for the job panel when status is nothing", async () => {
    vi.spyOn(sweepExcess, "previewSweepExcess").mockResolvedValue({ status: "nothing" });
    render(<RecoverExcessFunds {...makeProps()} />);
    await waitFor(() =>
      expect(screen.queryByTestId("sweep-button-job")).not.toBeInTheDocument()
    );
    expect(screen.queryByTestId("recover-excess-job-error")).not.toBeInTheDocument();
  });

  it("shows an error message with role=alert and a retry button when status is error", async () => {
    vi.spyOn(sweepExcess, "previewSweepExcess").mockResolvedValue({
      status: "error",
      message: "Simulation timed out",
    });
    render(<RecoverExcessFunds {...makeProps()} />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAttribute("data-testid", "recover-excess-job-error");
    expect(alert).toHaveTextContent("Simulation timed out");
    expect(screen.getByTestId("recover-excess-job-retry")).toBeInTheDocument();
  });

  it("re-runs the check when Retry is clicked", async () => {
    const spy = vi
      .spyOn(sweepExcess, "previewSweepExcess")
      .mockResolvedValueOnce({ status: "error", message: "fail" })
      .mockResolvedValueOnce({ status: "available", amount: BigInt(10_000_000) });

    render(<RecoverExcessFunds {...makeProps()} />);
    // Wait for the initial error.
    await screen.findByTestId("recover-excess-job-retry");

    fireEvent.click(screen.getByTestId("recover-excess-job-retry"));

    // After retry, should show the available amount.
    await waitFor(() =>
      expect(screen.getByTestId("sweep-amount-job")).toBeInTheDocument()
    );
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
