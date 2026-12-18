import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  checkNetworkMismatch,
  buildWalletSelectorMismatchMessage,
  isModalWalletLoading,
  subscribeToModalWalletLoading,
  startModalWalletOperation,
  endModalWalletOperation,
  withModalWalletLoader,
} from "@/app/lib/wallet_selector_modal";

// =============================================================
// checkNetworkMismatch (#1070)
// =============================================================

describe("checkNetworkMismatch", () => {
  it("returns no mismatch when walletNetwork is empty", () => {
    const result = checkNetworkMismatch("", "Test SDF Network ; September 2015");
    expect(result.mismatched).toBe(false);
    expect(result.warningMessage).toBeNull();
  });

  it("returns no mismatch when expectedNetwork is empty", () => {
    const result = checkNetworkMismatch("Test SDF Network ; September 2015", "");
    expect(result.mismatched).toBe(false);
    expect(result.warningMessage).toBeNull();
  });

  it("returns no mismatch when both inputs are empty", () => {
    const result = checkNetworkMismatch("", "");
    expect(result.mismatched).toBe(false);
    expect(result.warningMessage).toBeNull();
  });

  it("returns no mismatch when networks are equal", () => {
    const net = "Test SDF Network ; September 2015";
    const result = checkNetworkMismatch(net, net);
    expect(result.mismatched).toBe(false);
    expect(result.warningMessage).toBeNull();
  });

  it("returns mismatch and message when networks differ", () => {
    const result = checkNetworkMismatch(
      "Test SDF Network ; September 2015",
      "Public Global Stellar Network ; September 2015"
    );
    expect(result.mismatched).toBe(true);
    expect(result.warningMessage).not.toBeNull();
    // "Test SDF Network ; September 2015" is 33 chars — not truncated.
    expect(result.warningMessage).toContain("Test SDF Network ; September 2015");
    // "Public Global Stellar Network ; September 2015" is 46 chars — truncated to first 20 + "…".
    expect(result.warningMessage).toContain("Public Global Stella…");
  });

  it("truncates a wallet network string longer than 40 characters with …", () => {
    const longNetwork = "A".repeat(41);
    const result = checkNetworkMismatch(longNetwork, "short-network");
    expect(result.mismatched).toBe(true);
    expect(result.warningMessage).toContain("…");
    // The displayed portion should be 20 characters of the original + ellipsis
    expect(result.warningMessage).toContain("A".repeat(20) + "…");
  });

  it("truncates an expected network string longer than 40 characters with …", () => {
    const longNetwork = "B".repeat(41);
    const result = checkNetworkMismatch("short-network", longNetwork);
    expect(result.mismatched).toBe(true);
    expect(result.warningMessage).toContain("…");
    expect(result.warningMessage).toContain("B".repeat(20) + "…");
  });

  it("does not truncate a network string of exactly 40 characters", () => {
    const net40 = "C".repeat(40);
    const result = checkNetworkMismatch(net40, "different-network");
    expect(result.mismatched).toBe(true);
    expect(result.warningMessage).toContain(net40);
    expect(result.warningMessage).not.toContain("…");
  });
});

// =============================================================
// buildWalletSelectorMismatchMessage (#1070)
// =============================================================

describe("buildWalletSelectorMismatchMessage", () => {
  it("returns null when networks match", () => {
    const net = "Test SDF Network ; September 2015";
    expect(buildWalletSelectorMismatchMessage("freighter", net, net)).toBeNull();
  });

  it("returns a string when networks differ", () => {
    const msg = buildWalletSelectorMismatchMessage(
      "freighter",
      "Test SDF Network ; September 2015",
      "Public Global Stellar Network ; September 2015"
    );
    expect(msg).not.toBeNull();
    expect(typeof msg).toBe("string");
  });

  it("capitalises the wallet id in the message", () => {
    const msg = buildWalletSelectorMismatchMessage(
      "freighter",
      "Test SDF Network ; September 2015",
      "Public Global Stellar Network ; September 2015"
    );
    expect(msg).toContain("Freighter");
  });

  it("capitalises a multi-character wallet id correctly", () => {
    const msg = buildWalletSelectorMismatchMessage("albedo", "net-a", "net-b");
    expect(msg).toContain("Albedo");
  });

  it("returns null when walletNetwork is empty", () => {
    expect(
      buildWalletSelectorMismatchMessage(
        "freighter",
        "",
        "Public Global Stellar Network ; September 2015"
      )
    ).toBeNull();
  });

  it("returns null when appNetwork is empty", () => {
    expect(
      buildWalletSelectorMismatchMessage("freighter", "Test SDF Network ; September 2015", "")
    ).toBeNull();
  });
});

// =============================================================
// Loading-state helpers (#1071)
// =============================================================

describe("subscribeToModalWalletLoading", () => {
  beforeEach(() => {
    // Reset module-level counter to zero before each test.
    // Drive it to zero by ending any excess operations.
    while (isModalWalletLoading()) {
      endModalWalletOperation();
    }
  });

  it("calls a new subscriber immediately with the current state (idle)", () => {
    const listener = vi.fn();
    const unsub = subscribeToModalWalletLoading(listener);
    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(false);
    unsub();
  });

  it("calls a new subscriber immediately with true when already loading", () => {
    startModalWalletOperation();
    const listener = vi.fn();
    const unsub = subscribeToModalWalletLoading(listener);
    expect(listener).toHaveBeenCalledWith(true);
    unsub();
    endModalWalletOperation();
  });

  it("notifies subscriber when operation starts", () => {
    const listener = vi.fn();
    const unsub = subscribeToModalWalletLoading(listener);
    listener.mockClear();

    startModalWalletOperation();
    expect(listener).toHaveBeenCalledWith(true);

    endModalWalletOperation();
    unsub();
  });

  it("notifies subscriber when operation ends", () => {
    startModalWalletOperation();
    const listener = vi.fn();
    const unsub = subscribeToModalWalletLoading(listener);
    listener.mockClear();

    endModalWalletOperation();
    expect(listener).toHaveBeenCalledWith(false);
    unsub();
  });

  it("unsubscribed listener is no longer called", () => {
    const listener = vi.fn();
    const unsub = subscribeToModalWalletLoading(listener);
    unsub();
    listener.mockClear();

    startModalWalletOperation();
    expect(listener).not.toHaveBeenCalled();
    endModalWalletOperation();
  });
});

describe("nested startModalWalletOperation / endModalWalletOperation", () => {
  beforeEach(() => {
    while (isModalWalletLoading()) {
      endModalWalletOperation();
    }
  });

  it("stays loading until every nested start has a matching end", () => {
    startModalWalletOperation();
    startModalWalletOperation();
    expect(isModalWalletLoading()).toBe(true);

    endModalWalletOperation();
    expect(isModalWalletLoading()).toBe(true);

    endModalWalletOperation();
    expect(isModalWalletLoading()).toBe(false);
  });

  it("an extra endModalWalletOperation does not go below zero", () => {
    endModalWalletOperation();
    expect(isModalWalletLoading()).toBe(false);

    // Should still be false — not negative.
    endModalWalletOperation();
    expect(isModalWalletLoading()).toBe(false);
  });
});

describe("withModalWalletLoader", () => {
  beforeEach(() => {
    while (isModalWalletLoading()) {
      endModalWalletOperation();
    }
  });

  afterEach(() => {
    while (isModalWalletLoading()) {
      endModalWalletOperation();
    }
  });

  it("ends the operation after a successful wrapped call", async () => {
    await withModalWalletLoader(async () => "ok");
    expect(isModalWalletLoading()).toBe(false);
  });

  it("returns the value from the wrapped function", async () => {
    const result = await withModalWalletLoader(async () => 42);
    expect(result).toBe(42);
  });

  it("ends the operation after the wrapped call throws", async () => {
    await expect(
      withModalWalletLoader(async () => {
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");

    expect(isModalWalletLoading()).toBe(false);
  });

  it("rethrows the error from the wrapped call", async () => {
    const error = new Error("wallet failed");
    await expect(
      withModalWalletLoader(async () => {
        throw error;
      })
    ).rejects.toBe(error);
  });

  it("sets loading to true while the operation is in flight", async () => {
    let loadingDuringCall = false;
    await withModalWalletLoader(async () => {
      loadingDuringCall = isModalWalletLoading();
    });
    expect(loadingDuringCall).toBe(true);
  });
});
