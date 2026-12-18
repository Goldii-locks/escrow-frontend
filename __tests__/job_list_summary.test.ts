import { describe, it, expect } from "vitest";
import { formatRelativeTime, roleLabel } from "@/app/lib/job_list_summary";

describe("roleLabel", () => {
  it("labels each known role", () => {
    expect(roleLabel("client")).toBe("Client");
    expect(roleLabel("freelancer")).toBe("Freelancer");
    expect(roleLabel("arbiter")).toBe("Arbiter");
  });
});

describe("formatRelativeTime", () => {
  const now = 1_700_000_000_000;

  it("switches from just now to minutes at 60 seconds", () => {
    expect(formatRelativeTime(new Date(now - 59_000).toISOString(), now)).toBe("just now");
    expect(formatRelativeTime(new Date(now - 60_000).toISOString(), now)).toBe("1m ago");
    expect(formatRelativeTime(new Date(now - 59 * 60_000).toISOString(), now)).toBe("59m ago");
  });

  it("switches from minutes to hours at 60 minutes", () => {
    expect(formatRelativeTime(new Date(now - 60 * 60_000).toISOString(), now)).toBe("1h ago");
    expect(formatRelativeTime(new Date(now - 23 * 3_600_000).toISOString(), now)).toBe("23h ago");
  });

  it("switches from hours to days at 24 hours", () => {
    expect(formatRelativeTime(new Date(now - 24 * 3_600_000).toISOString(), now)).toBe("1d ago");
    expect(formatRelativeTime(new Date(now - 3 * 86_400_000).toISOString(), now)).toBe("3d ago");
  });

  it("reads numbers below 1e12 as epoch seconds and above as epoch milliseconds", () => {
    const seconds = Math.floor(now / 1000);
    expect(formatRelativeTime(seconds - 90, now)).toBe("1m ago");
    expect(formatRelativeTime(now - 90_000, now)).toBe("1m ago");
  });

  it("returns null for an unparsable string and clamps future times to just now", () => {
    expect(formatRelativeTime("not a timestamp", now)).toBeNull();
    expect(formatRelativeTime(new Date(now + 60_000).toISOString(), now)).toBe("just now");
  });
});
