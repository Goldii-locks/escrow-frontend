// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import NotificationBell, { NotificationBellProps } from "@/app/components/NotificationBell";
import type { NotificationItem } from "@/app/components/NotificationBell";

const notifications: NotificationItem[] = [
  {
    id: "notif-1",
    title: "Milestone Approved",
    message: "Milestone #2 'Frontend Integration' was approved by the client.",
    timestamp: "10 mins ago",
    read: false,
    type: "success",
  },
  {
    id: "notif-2",
    title: "Payout Received",
    message: "Payment of 250.00 XLM has been released to your wallet.",
    timestamp: "2 hours ago",
    read: false,
    type: "info",
  },
  {
    id: "notif-3",
    title: "Dispute Opened",
    message: "Client opened a dispute regarding Milestone #3 deliverables.",
    timestamp: "1 day ago",
    read: false,
    type: "warning",
  },
  {
    id: "notif-4",
    title: "Contract Created",
    message: "Escrow contract #842 was initialized on Testnet.",
    timestamp: "3 days ago",
    read: true,
    type: "info",
  },
];

const states: Record<string, Partial<NotificationBellProps>> = {
  Default: { unreadCount: 0, hasUnread: false, isOpen: false, notifications: [] },
  WithUnreadBadge: { unreadCount: 3, hasUnread: true, isOpen: false, notifications },
  HighUnreadCount: { unreadCount: 120, hasUnread: true, isOpen: false, notifications },
  OpenWithNotifications: { unreadCount: 3, hasUnread: true, isOpen: true, notifications },
  OpenEmpty: { unreadCount: 0, hasUnread: false, isOpen: true, notifications: [] },
  LoadingState: { unreadCount: 0, isOpen: true, isLoading: true, notifications: [] },
  ErrorState: {
    unreadCount: 0,
    isOpen: true,
    error: "Failed to connect to notification service. Please try again.",
    notifications: [],
  },
  Disabled: { unreadCount: 2, disabled: true, isOpen: false, notifications },
  AllRead: {
    unreadCount: 0,
    hasUnread: false,
    isOpen: true,
    notifications: notifications.map((item) => ({ ...item, read: true })),
  },
};

describe("NotificationBell — rendering states", () => {
  it("renders Default state correctly", () => {
    render(<NotificationBell {...(states.Default as NotificationBellProps)} />);
    expect(screen.getByTestId("notification-bell")).toHaveAttribute("data-status", "read");
    expect(screen.queryByTestId("notification-badge")).not.toBeInTheDocument();
  });

  it("renders WithUnreadBadge state correctly", () => {
    render(<NotificationBell {...(states.WithUnreadBadge as NotificationBellProps)} />);
    expect(screen.getByTestId("notification-bell")).toHaveAttribute("data-status", "unread");
    expect(screen.getByTestId("notification-badge")).toHaveTextContent("3");
  });

  it("renders HighUnreadCount state correctly", () => {
    render(<NotificationBell {...(states.HighUnreadCount as NotificationBellProps)} />);
    expect(screen.getByTestId("notification-badge")).toHaveTextContent("99+");
  });

  it("renders OpenWithNotifications state correctly", () => {
    render(<NotificationBell {...(states.OpenWithNotifications as NotificationBellProps)} />);
    expect(screen.getByTestId("notification-dropdown")).toBeInTheDocument();
    expect(screen.getByText("Milestone Approved")).toBeInTheDocument();
    expect(screen.getByText("Payout Received")).toBeInTheDocument();
    expect(screen.getByText("Dispute Opened")).toBeInTheDocument();
  });

  it("renders OpenEmpty state correctly", () => {
    render(<NotificationBell {...(states.OpenEmpty as NotificationBellProps)} />);
    expect(screen.getByTestId("notification-dropdown")).toBeInTheDocument();
    expect(screen.getByTestId("notification-empty")).toBeInTheDocument();
    expect(screen.getByText("No notifications yet")).toBeInTheDocument();
  });

  it("renders LoadingState state correctly", () => {
    render(<NotificationBell {...(states.LoadingState as NotificationBellProps)} />);
    expect(screen.getByTestId("notification-dropdown")).toBeInTheDocument();
    expect(screen.getByTestId("notification-loading")).toBeInTheDocument();
    expect(screen.getByText("Loading notifications…")).toBeInTheDocument();
  });

  it("renders ErrorState state correctly", () => {
    render(<NotificationBell {...(states.ErrorState as NotificationBellProps)} />);
    expect(screen.getByTestId("notification-dropdown")).toBeInTheDocument();
    expect(screen.getByTestId("notification-error")).toBeInTheDocument();
    expect(
      screen.getByText("Failed to connect to notification service. Please try again.")
    ).toBeInTheDocument();
  });

  it("renders Disabled state correctly", () => {
    render(<NotificationBell {...(states.Disabled as NotificationBellProps)} />);
    expect(screen.getByTestId("notification-bell")).toBeDisabled();
    expect(screen.getByTestId("notification-bell")).toHaveAttribute("data-status", "disabled");
    expect(screen.queryByTestId("notification-dropdown")).not.toBeInTheDocument();
  });

  it("renders AllRead state correctly", () => {
    render(<NotificationBell {...(states.AllRead as NotificationBellProps)} />);
    expect(screen.getByTestId("notification-dropdown")).toBeInTheDocument();
    expect(screen.getByText("Milestone Approved")).toBeInTheDocument();
    expect(screen.queryByLabelText("Unread")).not.toBeInTheDocument();
  });
});
