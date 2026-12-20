import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import RefundPanel from "@/app/components/RefundPanel";

const baseMilestones = [
  {
    index: 0,
    amount: "10000000",
    releasedAmount: "0",
    status: [],
    accepted: false,
    createdAt: 0,
  },
  {
    index: 1,
    amount: "20000000",
    releasedAmount: "0",
    status: [],
    accepted: false,
    createdAt: 0,
  },
];

const defaultProps = {
  isClient: true,
  isFunded: true,
  milestones: baseMilestones,
  onWithdrawUnaccepted: vi.fn(),
  onReclaimOverdue: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  defaultProps.onWithdrawUnaccepted.mockClear();
  defaultProps.onReclaimOverdue.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("RefundPanel", () => {
  it("renders nothing for a non-client", () => {
    const { container } = render(
      <RefundPanel
        isClient={false}
        isFunded={true}
        milestones={baseMilestones}
        onWithdrawUnaccepted={vi.fn()}
        onReclaimOverdue={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("shows the not funded card for an unfunded job", () => {
    render(
      <RefundPanel
        isClient={true}
        isFunded={false}
        milestones={[]}
        onWithdrawUnaccepted={vi.fn()}
        onReclaimOverdue={vi.fn()}
      />,
    );

    expect(screen.getByTestId("refund-panel-not-funded")).toBeInTheDocument();
    expect(screen.getByText(/not been funded yet/i)).toBeInTheDocument();
  });

  it("shows withdraw-unaccepted button when past the 7-day window", () => {
    vi.useFakeTimers();
    vi.setSystemTime(8 * 24 * 60 * 60 * 1000); // 8 days after milestone creation

    render(
      <RefundPanel
        isClient={true}
        isFunded={true}
        milestones={baseMilestones}
        onWithdrawUnaccepted={defaultProps.onWithdrawUnaccepted}
        onReclaimOverdue={defaultProps.onReclaimOverdue}
      />,
    );

    expect(screen.getByTestId("refund-withdraw-button")).toBeInTheDocument();
    expect(screen.queryByTestId("refund-withdraw-timer")).not.toBeInTheDocument();
  });

  it("shows the Available in timer before the 7-day window elapses", () => {
    vi.useFakeTimers();
    vi.setSystemTime(3 * 24 * 60 * 60 * 1000); // 3 days after milestone creation

    render(
      <RefundPanel
        isClient={true}
        isFunded={true}
        milestones={baseMilestones}
        onWithdrawUnaccepted={defaultProps.onWithdrawUnaccepted}
        onReclaimOverdue={defaultProps.onReclaimOverdue}
      />,
    );

    expect(screen.getByTestId("refund-withdraw-timer")).toBeInTheDocument();
    expect(screen.getByText(/available in/i)).toBeInTheDocument();
    expect(screen.queryByTestId("refund-withdraw-button")).not.toBeInTheDocument();
  });

  it("hides withdraw-unaccepted when every milestone is accepted", () => {
    const acceptedMilestones = baseMilestones.map((m) => ({
      ...m,
      accepted: true,
    }));

    render(
      <RefundPanel
        isClient={true}
        isFunded={true}
        milestones={acceptedMilestones}
        onWithdrawUnaccepted={defaultProps.onWithdrawUnaccepted}
        onReclaimOverdue={defaultProps.onReclaimOverdue}
      />,
    );

    expect(
      screen.queryByTestId("refund-panel-withdraw-unaccepted"),
    ).not.toBeInTheDocument();
  });

  it("reclaim-overdue lists only milestones past the grace period", () => {
    vi.useFakeTimers();
    vi.setSystemTime(10 * 24 * 60 * 60 * 1000); // 10 days after creation

    const mixedMilestones = [
      { ...baseMilestones[0], createdAt: 0, accepted: false }, // 10 days old -> overdue
      { ...baseMilestones[1], createdAt: 5 * 24 * 60 * 60 * 1000, accepted: false }, // 5 days old -> not overdue
    ];

    render(
      <RefundPanel
        isClient={true}
        isFunded={true}
        milestones={mixedMilestones}
        onWithdrawUnaccepted={defaultProps.onWithdrawUnaccepted}
        onReclaimOverdue={defaultProps.onReclaimOverdue}
      />,
    );

    expect(screen.getByTestId("refund-reclaim-0")).toBeInTheDocument();
    expect(screen.queryByTestId("refund-reclaim-1")).not.toBeInTheDocument();
  });

  it("calls onWithdrawUnaccepted when withdraw button is clicked", () => {
    vi.useFakeTimers();
    vi.setSystemTime(8 * 24 * 60 * 60 * 1000);

    render(
      <RefundPanel
        isClient={true}
        isFunded={true}
        milestones={baseMilestones}
        onWithdrawUnaccepted={defaultProps.onWithdrawUnaccepted}
        onReclaimOverdue={defaultProps.onReclaimOverdue}
      />,
    );

    fireEvent.click(screen.getByTestId("refund-withdraw-button"));
    expect(defaultProps.onWithdrawUnaccepted).toHaveBeenCalledTimes(1);
  });

  it("calls onReclaimOverdue with the milestone index when reclaim is clicked", () => {
    vi.useFakeTimers();
    vi.setSystemTime(10 * 24 * 60 * 60 * 1000);

    const mixedMilestones = [
      { ...baseMilestones[0], createdAt: 0, accepted: false },
    ];

    render(
      <RefundPanel
        isClient={true}
        isFunded={true}
        milestones={mixedMilestones}
        onWithdrawUnaccepted={defaultProps.onWithdrawUnaccepted}
        onReclaimOverdue={defaultProps.onReclaimOverdue}
      />,
    );

    fireEvent.click(screen.getByTestId("refund-reclaim-button-0"));
    expect(defaultProps.onReclaimOverdue).toHaveBeenCalledWith(0);
  });
});
