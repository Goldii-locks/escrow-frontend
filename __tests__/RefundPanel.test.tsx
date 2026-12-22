import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import RefundPanel from "@/app/components/RefundPanel";
import type { Job } from "@/app/lib/api_schemas";

function makeJob(overrides: Record<string, unknown> = {}): Job {
  return {
    funded: true,
    fundedAt: 1_000,
    acceptedCount: 0,
    milestoneCount: 1,
    milestones: [{ index: 0, amount: "10000000", funded: true, status: ["Pending"], dueAt: null }],
    ...overrides,
  } as unknown as Job;
}

const noop = vi.fn();

describe("RefundPanel", () => {
  it("renders nothing for a non-client", () => {
    const { container } = render(
      <RefundPanel job={makeJob()} address={null} isClient={false} onRefund={noop} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("shows the not-funded card for an unfunded job", () => {
    render(<RefundPanel job={makeJob({ funded: false })} address="GA" isClient onRefund={noop} />);
    expect(screen.getByTestId("refund-panel-not-funded")).toBeInTheDocument();
    expect(screen.queryByTestId("refund-panel")).toBeNull();
  });

  it("offers withdraw-unaccepted once the 7-day window has passed and reports it", () => {
    const onRefund = vi.fn();
    render(<RefundPanel job={makeJob()} address="GA" isClient onRefund={onRefund} />);
    fireEvent.click(screen.getByTestId("refund-panel-withdraw-button"));
    expect(onRefund).toHaveBeenCalledTimes(1);
    expect(onRefund.mock.calls[0][0]).toBe("withdraw_unaccepted");
  });

  it("disables withdraw-unaccepted when every milestone is accepted", () => {
    render(
      <RefundPanel job={makeJob({ acceptedCount: 1 })} address="GA" isClient onRefund={noop} />
    );
    expect(screen.getByTestId("refund-panel-withdraw-button")).toBeDisabled();
  });

  it("shows the empty state when no milestone is reclaimable", () => {
    render(<RefundPanel job={makeJob()} address="GA" isClient onRefund={noop} />);
    expect(screen.getByTestId("refund-panel-reclaim-empty")).toBeInTheDocument();
  });
});
