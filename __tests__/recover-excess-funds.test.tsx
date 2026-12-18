// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecoverExcessFunds from "@/app/components/RecoverExcessFunds";
import * as sweepExcess from "@/app/lib/sweep_excess";

describe("RecoverExcessFunds — job token panel (#1046)", () => {
  const defaultProps = {
    contractId: "CCONTRACT",
    jobTokenAddress: "CTOKEN",
    recipientAddress: "GRECIPIENT",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows the job panel with amount when status is available", async () => {
    vi.spyOn(sweepExcess, "previewSweepExcess").mockResolvedValue({
      status: "available",
      amount: "5.00 XLM",
    });
    render(<RecoverExcessFunds {...defaultProps} />);
    await waitFor(() =>
      expect(screen.getByTestId("recover-excess-job-panel")).toBeInTheDocument()
    );
    expect(screen.getByTestId("recover-excess-job-amount")).toHaveTextContent("5.00 XLM");
    expect(screen.queryByTestId("recover-excess-job-error")).not.toBeInTheDocument();
  });

  it("renders nothing for the job panel when status is nothing", async () => {
    vi.spyOn(sweepExcess, "previewSweepExcess").mockResolvedValue({ status: "nothing" });
    render(<RecoverExcessFunds {...defaultProps} />);
    // Wait for the check to settle.
    await waitFor(() =>
      expect(screen.queryByTestId("recover-excess-job-loading")).not.toBeInTheDocument()
    );
    expect(screen.queryByTestId("recover-excess-job-panel")).not.toBeInTheDocument();
    expect(screen.queryByTestId("recover-excess-job-error")).not.toBeInTheDocument();
  });

  it("shows an error message with role=alert and a retry button when status is error", async () => {
    vi.spyOn(sweepExcess, "previewSweepExcess").mockResolvedValue({
      status: "error",
      message: "Simulation timed out",
    });
    render(<RecoverExcessFunds {...defaultProps} />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAttribute("data-testid", "recover-excess-job-error");
    expect(alert).toHaveTextContent("Simulation timed out");
    expect(screen.getByTestId("recover-excess-job-retry")).toBeInTheDocument();
  });

  it("re-runs the check when Retry is clicked", async () => {
    const spy = vi
      .spyOn(sweepExcess, "previewSweepExcess")
      .mockResolvedValueOnce({ status: "error", message: "fail" })
      .mockResolvedValueOnce({ status: "available", amount: "1.00 XLM" });

    render(<RecoverExcessFunds {...defaultProps} />);
    // Wait for the initial error.
    await screen.findByTestId("recover-excess-job-retry");

    fireEvent.click(screen.getByTestId("recover-excess-job-retry"));

    // After retry, should show the available amount.
    await waitFor(() =>
      expect(screen.getByTestId("recover-excess-job-amount")).toHaveTextContent("1.00 XLM")
    );
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
