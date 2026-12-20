import { describe, expect, it } from "vitest";
import {
  formatTxError,
  formatCreateEscrowError,
  isWalletAvailabilityError,
} from "@/app/lib/errors";

describe("transaction signer wallet availability errors", () => {
  it.each([
    "Freighter not found",
    "Wallet extension is not installed",
    "No wallet extension detected",
  ])("recognizes missing wallet message: %s", (message) => {
    expect(isWalletAvailabilityError(new Error(message))).toBe(true);
    expect(formatTxError(new Error(message))).toBe(
      "Wallet not available. Install Freighter and connect your wallet."
    );
  });

  it("preserves an actionable fallback for an unavailable wallet", () => {
    expect(formatTxError(new Error("Wallet unavailable"))).toContain(
      "Install Freighter"
    );
  });

  it("does not misclassify an unrelated wallet RPC failure", () => {
    const error = new Error("Wallet RPC request timed out");

    expect(isWalletAvailabilityError(error)).toBe(false);
    expect(formatTxError(error)).toBe("Wallet RPC request timed out");
  });
});

describe("factory and escrow error code tables (#1039)", () => {
  it.each([
    [1001, "The factory is not initialized."],
    [1002, "The factory is already initialized."],
    [1003, "You are not authorized to create escrows through this factory."],
    [1004, "This token is not accepted by the factory."],
    [1005, "Add at least one milestone."],
    [1006, "Too many tokens provided."],
    [1007, "Arithmetic overflow occurred."],
    [1008, "No pending wasm hash to execute."],
    [1009, "Invalid wasm hash provided."],
    [1010, "Escrow not found."],
    [1011, "The escrow is in an invalid state."],
    [1012, "The wasm binary was not found."],
    [1013, "The factory is paused."],
  ])("maps factory code %i to its user-facing message", (code, expected) => {
    expect(formatCreateEscrowError(code)).toBe(expected);
  });

  it.each([
    [1, "The escrow is not initialized."],
    [2, "The escrow is already initialized."],
    [3, "You are not authorized to perform this action."],
    [4, "Insufficient funds to complete this action."],
    [5, "Invalid amount."],
  ])("maps escrow code %i to its user-facing message", (code, expected) => {
    expect(formatCreateEscrowError(code)).toBe(expected);
  });

  it("falls back to a generic message for an unknown code", () => {
    expect(formatCreateEscrowError(9999)).toBe(
      "The contract rejected this transaction (error code 9999)."
    );
  });

  it("does not let factory codes leak into escrow lookups", () => {
    expect(formatCreateEscrowError(3)).toBe("You are not authorized to perform this action.");
    expect(formatCreateEscrowError(1003)).toBe(
      "You are not authorized to create escrows through this factory."
    );
  });
});