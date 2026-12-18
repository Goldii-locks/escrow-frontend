/**
 * approval_speed.ts — Formatting utilities for approval time display.
 *
 * Pure functions, no React or network dependencies.
 */

export function formatSecondsToTime(seconds: number): string {
  if (seconds < 0) return "0.0 days";

  const hours = seconds / 3600;
  if (hours < 1) {
    const minutes = Math.round(seconds / 60);
    return `${minutes} min`;
  }
  if (hours < 24) {
    return `${hours.toFixed(1)} hours`;
  }
  const days = hours / 24;
  return `${days.toFixed(1)} days`;
}

export interface ApprovalSpeedData {
  count: number;
  averageSeconds: number | null;
  medianSeconds: number | null;
  autoReleased: number;
}

export interface ApprovalSpeedResponse {
  address: string;
  asClient: ApprovalSpeedData;
  asFreelancer: ApprovalSpeedData;
}

export function formatApprovalLine(
  label: string,
  data: ApprovalSpeedData,
  role: "client" | "freelancer"
): string | null {
  if (data.count === 0) return null;

  const parts: string[] = [];

  if (data.averageSeconds !== null) {
    const avgStr = formatSecondsToTime(data.averageSeconds);
    if (role === "client") {
      parts.push(`you approve in ${avgStr} on average`);
    } else {
      parts.push(`you are approved in ${avgStr} on average`);
    }
  } else if (data.medianSeconds !== null) {
    const medianStr = formatSecondsToTime(data.medianSeconds);
    if (role === "client") {
      parts.push(`you approve in ${medianStr} (median)`);
    } else {
      parts.push(`you are approved in ${medianStr} (median)`);
    }
  }

  const countStr = `${data.count} milestone${data.count === 1 ? "" : "s"}`;
  parts.push(countStr);

  if (data.autoReleased > 0) {
    parts.push(`${data.autoReleased} auto-released`);
  }

  return `As ${label}: ${parts.join(" · ")}`;
}