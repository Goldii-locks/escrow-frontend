import { describe, expect, it } from "vitest";
import {
  ERROR_MESSAGES,
  FACTORY_ERROR_MESSAGES,
  formatCreateEscrowError,
  formatTxError,
  isWalletAvailabilityError,
  isWalletRejectedError,
  WalletRejectedError,
  WalletUnavailableError,
} from "@/app/lib/errors";

describe("transaction signer wallet availability errors", () => {
  it.each([
    "Freighter not found",
    "Wallet extension is not installed",
    "No wallet extension detected",
    "Wallet unavailable",
  ])("recognizes missing wallet message: %s", (message) => {
    expect(isWalletAvailabilityError(new Error(message))).toBe(true);
  });

  it("does not misclassify an unrelated wallet RPC failure", () => {
    const error = new Error("Wallet RPC request timed out");

    expect(isWalletAvailabilityError(error)).toBe(false);
    expect(formatTxError(error)).toBe("Wallet RPC request timed out");
  });
});

describe("isWalletRejectedError", () => {
  it.each([
    "User rejected the request",
    "user declined the signature",
    "Request rejected by wallet",
    "denied by the user",
    "user cancelled",
    "user canceled",
  ])("recognizes wallet rejection message: %s", (message) => {
    expect(isWalletRejectedError(new Error(message))).toBe(true);
  });

  it("does not classify unrelated errors or non-Error values as wallet rejection", () => {
    expect(isWalletRejectedError(new Error("network timeout"))).toBe(false);
    expect(isWalletRejectedError("user rejected")).toBe(false);
    expect(isWalletRejectedError({ message: "user rejected" })).toBe(false);
    expect(isWalletRejectedError(null)).toBe(false);
  });
});

// =============================================================================
// #687 — per-wallet install links
// =============================================================================

describe("WalletUnavailableError", () => {
  it.each([
    ["freighter", "Freighter", "https://www.freighter.app/"],
    ["albedo", "Albedo", "https://albedo.link/"],
    ["xbull", "xBull", "https://xbull.app/"],
    ["hana", "Hana", "https://hanastellar.com/"],
  ])("names the wallet and sets walletId for %s", (id, label, url) => {
    const err = new WalletUnavailableError(id);
    expect(err.walletId).toBe(id);
    expect(err.message).toContain(label);
    expect(err.message).toContain("installed and unlocked");
    // isWalletAvailabilityError must recognise the typed error
    expect(isWalletAvailabilityError(err)).toBe(true);
    // formatTxError must include the install link
    const formatted = formatTxError(err);
    expect(formatted).toContain(label);
    expect(formatted).toContain(url);
  });

  it("falls back to the raw walletId as label for an unknown wallet", () => {
    const err = new WalletUnavailableError("my-custom-wallet");
    expect(err.message).toContain("my-custom-wallet");
  });
});

describe("formatTxError — per-wallet install links (#687)", () => {
  it("names Freighter only for Freighter", () => {
    const err = new WalletUnavailableError("freighter");
    const message = formatTxError(err);
    expect(message).toContain("Freighter");
    expect(message).not.toMatch(/xBull|Albedo|Hana/i);
  });

  it("names xBull for an xBull availability error and does not mention Freighter", () => {
    const err = new WalletUnavailableError("xbull");
    const message = formatTxError(err);
    expect(message).toContain("xBull");
    expect(message).not.toContain("Freighter");
    expect(message).toContain("https://xbull.app/");
  });

  it("names Albedo for an Albedo availability error and does not mention Freighter", () => {
    const err = new WalletUnavailableError("albedo");
    const message = formatTxError(err);
    expect(message).toContain("Albedo");
    expect(message).not.toContain("Freighter");
    expect(message).toContain("https://albedo.link/");
  });

  it("names Hana for a Hana availability error and does not mention Freighter", () => {
    const err = new WalletUnavailableError("hana");
    const message = formatTxError(err);
    expect(message).toContain("Hana");
    expect(message).not.toContain("Freighter");
    expect(message).toContain("https://hanastellar.com/");
  });

  it("accepts an optional walletId for a plain availability error", () => {
    const message = formatTxError(new Error("Wallet unavailable"), "xbull");
    expect(message).toContain("xBull");
    expect(message).toContain("https://xbull.app/");
  });

  it("falls back to generic message when walletId is unknown", () => {
    const message = formatTxError(new Error("Wallet unavailable"), "unknown-wallet");
    expect(message).toContain("Wallet not available");
    expect(message).not.toContain("Freighter");
  });

  it("still handles WalletRejectedError unchanged", () => {
    expect(formatTxError(new WalletRejectedError())).toBe(
      "You declined the transaction in your wallet."
    );
  });
});

describe("formatCreateEscrowError", () => {
  const reverted = (code: number) => new Error(`Contract execution reverted (error code ${code})`);

  it("reads escrow-factory codes for create_escrow, not the escrow's", () => {
    expect(formatCreateEscrowError(reverted(4))).toBe(FACTORY_ERROR_MESSAGES[4]);
    expect(formatTxError(reverted(4))).toBe(ERROR_MESSAGES[4]);
  });

  it("falls back to the escrow's messages for errors from the new escrow's constructor", () => {
    expect(formatCreateEscrowError(reverted(12))).toBe(ERROR_MESSAGES[12]);
  });

  it("keeps wallet handling", () => {
    expect(formatCreateEscrowError(new WalletRejectedError())).toBe(
      "You declined the transaction in your wallet."
    );
  });
});

// =============================================================================
// #803 — every known contract error code must have a message
// =============================================================================

describe("ERROR_MESSAGES completeness (#803)", () => {
  // The escrow contract's `Error` enum isn't importable from this frontend
  // repo (no vendored Rust source or generated TS bindings were found), so
  // this is the known full set of valid codes as of this fix. If the
  // contract enum grows, this list — and ERROR_MESSAGES — needs a manual
  // update; there is no automatic source of truth to check against.
  const KNOWN_CONTRACT_ERROR_CODES = Array.from({ length: 57 }, (_, i) => i + 1);

  it.each(KNOWN_CONTRACT_ERROR_CODES)("has a message for code %i", (code) => {
    expect(ERROR_MESSAGES[code]).toBeTypeOf("string");
    expect(ERROR_MESSAGES[code].length).toBeGreaterThan(0);
  });

  it("factory map covers AlreadyInitialized (2) and Unauthorized (3)", () => {
    expect(FACTORY_ERROR_MESSAGES[2]).toBeTypeOf("string");
    expect(FACTORY_ERROR_MESSAGES[3]).toBeTypeOf("string");
  });
});

describe("formatTxError with a transaction hash (#1036)", () => {
  it("appends the hash carried by the error so the user can find the transaction", () => {
    const err = Object.assign(new Error("Your transaction was rejected by the network."), {
      txHash: "abc123",
    });
    expect(formatTxError(err)).toBe("Your transaction was rejected by the network. (tx: abc123)");
  });

  it("leaves errors without a hash unchanged", () => {
    expect(formatTxError(new Error("Plain failure"))).toBe("Plain failure");
  });
});
