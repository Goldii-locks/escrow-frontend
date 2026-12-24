import { describe, it, expect } from "vitest";
import {
  formatSecondsToTime,
  formatApprovalLine,
  type ApprovalSpeedData,
} from "@/app/lib/approval_speed";

describe("approval_speed formatter", () => {
  describe("formatSecondsToTime", () => {
    it("formats seconds as minutes when under an hour", () => {
      expect(formatSecondsToTime(60)).toBe("1 min");
      expect(formatSecondsToTime(300)).toBe("5 min");
      expect(formatSecondsToTime(3540)).toBe("59 min");
    });

    it("formats seconds as hours when under a day", () => {
      expect(formatSecondsToTime(3600)).toBe("1.0 hours");
      expect(formatSecondsToTime(7200)).toBe("2.0 hours");
      expect(formatSecondsToTime(18000)).toBe("5.0 hours");
      expect(formatSecondsToTime(5400)).toBe("1.5 hours");
    });

    it("formats seconds as days when 24+ hours", () => {
      expect(formatSecondsToTime(86400)).toBe("1.0 days");
      expect(formatSecondsToTime(172800)).toBe("2.0 days");
      expect(formatSecondsToTime(43200)).toBe("12.0 hours");
      expect(formatSecondsToTime(129600)).toBe("1.5 days");
    });

    it("handles zero and negative values", () => {
      expect(formatSecondsToTime(0)).toBe("0.0 days");
      expect(formatSecondsToTime(-1)).toBe("0.0 days");
    });
  });

  describe("formatApprovalLine", () => {
    const mockClientData: ApprovalSpeedData = {
      count: 3,
      averageSeconds: 86400,
      medianSeconds: 43200,
      autoReleased: 1,
    };

    const mockFreelancerData: ApprovalSpeedData = {
      count: 2,
      averageSeconds: 172800,
      medianSeconds: 129600,
      autoReleased: 0,
    };

    it("formats client line with average and count", () => {
      const result = formatApprovalLine("client", mockClientData, "client");
      expect(result).toContain("As client:");
      expect(result).toContain("you approve in");
      expect(result).toContain("1.0 days");
      expect(result).toContain("3 milestones");
      expect(result).toContain("1 auto-released");
    });

    it("formats freelancer line with average and count", () => {
      const result = formatApprovalLine("freelancer", mockFreelancerData, "freelancer");
      expect(result).toContain("As freelancer:");
      expect(result).toContain("you are approved in");
      expect(result).toContain("2.0 days");
      expect(result).toContain("2 milestones");
      expect(result).not.toContain("auto-released");
    });

    it("returns null when count is zero", () => {
      const zeroData: ApprovalSpeedData = {
        count: 0,
        averageSeconds: null,
        medianSeconds: null,
        autoReleased: 0,
      };
      expect(formatApprovalLine("client", zeroData, "client")).toBeNull();
      expect(formatApprovalLine("freelancer", zeroData, "freelancer")).toBeNull();
    });

    it("uses median when average is null", () => {
      const medianOnly: ApprovalSpeedData = {
        count: 1,
        averageSeconds: null,
        medianSeconds: 86400,
        autoReleased: 0,
      };
      const result = formatApprovalLine("client", medianOnly, "client");
      expect(result).toContain("(median)");
      expect(result).toContain("1.0 days");
    });

    it("shows hours when under a day", () => {
      const hoursData: ApprovalSpeedData = {
        count: 1,
        averageSeconds: 7200,
        medianSeconds: null,
        autoReleased: 0,
      };
      const result = formatApprovalLine("freelancer", hoursData, "freelancer");
      expect(result).toContain("2.0 hours");
    });

    it("shows minutes when under an hour", () => {
      const minutesData: ApprovalSpeedData = {
        count: 1,
        averageSeconds: 1800,
        medianSeconds: null,
        autoReleased: 0,
      };
      const result = formatApprovalLine("client", minutesData, "client");
      expect(result).toContain("30 min");
    });

    it("pluralizes milestone correctly", () => {
      const single: ApprovalSpeedData = { count: 1, averageSeconds: 86400, medianSeconds: null, autoReleased: 0 };
      const multi: ApprovalSpeedData = { count: 5, averageSeconds: 86400, medianSeconds: null, autoReleased: 0 };

      expect(formatApprovalLine("client", single, "client")).toContain("1 milestone");
      expect(formatApprovalLine("client", multi, "client")).toContain("5 milestones");
    });

    it("pluralizes auto-released correctly", () => {
      const single: ApprovalSpeedData = { count: 1, averageSeconds: 86400, medianSeconds: null, autoReleased: 1 };
      const multi: ApprovalSpeedData = { count: 1, averageSeconds: 86400, medianSeconds: null, autoReleased: 3 };

      expect(formatApprovalLine("client", single, "client")).toContain("1 auto-released");
      expect(formatApprovalLine("client", multi, "client")).toContain("3 auto-released");
    });
  });
});