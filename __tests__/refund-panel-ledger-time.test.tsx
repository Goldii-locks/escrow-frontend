// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import RefundPanel from "@/app/components/RefundPanel";
import { JobSchema } from "@/app/lib/api_schemas";
import { RECLAIM_GRACE_MS, WITHDRAW_UNACCEPTED_WINDOW_MS } from "@/app/lib/milestone_actions";
import { setLedgerOffsetMs } from "@/app/lib/ledgerTime";

const start = Date.UTC(2025, 0, 1);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setLedgerOffsetMs(0);
});

describe("RefundPanel ledger time", () => {
  it("updates refund eligibility as time passes without remounting", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(start);
    setLedgerOffsetMs(0);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          result: { closeTime: Math.floor(Date.now() / 1000) },
        }),
      })
    );

    const job = JobSchema.parse({
      id: "job-1",
      funded: true,
      fundedAt: start - WITHDRAW_UNACCEPTED_WINDOW_MS + 10_000,
      acceptedCount: 0,
      milestoneCount: 1,
      milestones: [
        {
          index: 0,
          amount: "10000000",
          status: "Pending",
          funded: true,
          dueAt: start - RECLAIM_GRACE_MS + 10_000,
        },
      ],
    });

    render(<RefundPanel job={job} address="GCLIENT" isClient onRefund={vi.fn()} />);

    expect(screen.getByTestId("refund-panel-withdraw-timer")).toHaveTextContent("Available in");
    expect(screen.getByTestId("refund-panel-withdraw-button")).toHaveTextContent(
      "Not yet available"
    );
    expect(screen.getByTestId("refund-panel-reclaim-empty")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });

    expect(screen.queryByTestId("refund-panel-withdraw-timer")).not.toBeInTheDocument();
    expect(screen.getByTestId("refund-panel-withdraw-button")).toHaveTextContent("Withdraw");
    expect(screen.getByTestId("refund-panel-reclaim-0")).toBeInTheDocument();
    expect(screen.getByTestId("refund-panel-reclaim-button-0")).toHaveTextContent("Reclaim");
  });
});
