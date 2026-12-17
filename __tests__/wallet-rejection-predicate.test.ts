import { describe, expect, it } from "vitest";
import { isFreighterUserRejected } from "@/app/lib/wallet_session";
import { isWalletRejectedError } from "@/app/lib/errors";

/**
 * Issue #1073: isFreighterUserRejected must delegate to isWalletRejectedError
 * so the two predicates always agree and callers using either one see the same
 * set of rejection phrases.
 */
describe("isFreighterUserRejected delegates to isWalletRejectedError (#1073)", () => {
  const rejectionMessages = [
    "User rejected",
    "user declined the request",
    "Request rejected",
    "denied by the user",
    "user cancelled",
    "user canceled",
  ];

  it.each(rejectionMessages)(
    "both predicates return true for: %s",
    (message) => {
      const err = new Error(message);
      expect(isWalletRejectedError(err)).toBe(true);
      expect(isFreighterUserRejected(err)).toBe(true);
    }
  );

  it("both return false for a non-rejection error", () => {
    const err = new Error("Network timeout");
    expect(isWalletRejectedError(err)).toBe(false);
    expect(isFreighterUserRejected(err)).toBe(false);
  });

  it("both return false for a non-Error value", () => {
    expect(isWalletRejectedError("user rejected")).toBe(false);
    expect(isFreighterUserRejected("user rejected")).toBe(false);
  });

  it("isFreighterUserRejected and isWalletRejectedError always agree", () => {
    const cases = [
      new Error("user rejected"),
      new Error("user declined"),
      new Error("request rejected"),
      new Error("denied by the user"),
      new Error("user cancelled"),
      new Error("user canceled"),
      new Error("contract execution cancelled"),
      new Error("random error"),
      new Error("timeout"),
    ];
    for (const err of cases) {
      expect(isFreighterUserRejected(err)).toBe(isWalletRejectedError(err));
    }
  });
});
