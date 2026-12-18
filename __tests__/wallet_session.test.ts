// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import {
  FREIGHTER_SETUP_INSTRUCTION,
  detectFreighterExtension,
  checkFreighterAvailability,
  isFreighterUserRejected,
} from "@/app/lib/wallet_session";

vi.mock("@stellar/freighter-api", () => ({
  getAddress: vi.fn(),
  isConnected: vi.fn(),
}));

afterEach(() => {
  const w = window as unknown as Record<string, unknown>;
  delete w.freighterApi;
  delete w.freighter;
  vi.restoreAllMocks();
});

describe("detectFreighterExtension", () => {
  it("honours an explicit detector over the window probes", () => {
    expect(detectFreighterExtension(() => true)).toBe(true);
    expect(detectFreighterExtension(() => false)).toBe(false);
  });

  it("detects window.freighterApi and window.freighter", () => {
    const w = window as unknown as Record<string, unknown>;
    w.freighterApi = {};
    expect(detectFreighterExtension()).toBe(true);
    delete w.freighterApi;
    expect(detectFreighterExtension()).toBe(false);
    w.freighter = {};
    expect(detectFreighterExtension()).toBe(true);
  });
});

describe("checkFreighterAvailability", () => {
  it("reports available when the extension is detected", () => {
    expect(checkFreighterAvailability(() => true)).toEqual({
      available: true,
      status: "available",
      setupInstruction: null,
      warningMessage: null,
    });
  });

  it("reports unavailable with the setup instruction when it is missing", () => {
    const state = checkFreighterAvailability(() => false);
    expect(state.available).toBe(false);
    expect(state.status).toBe("unavailable");
    expect(state.setupInstruction).toBe(FREIGHTER_SETUP_INSTRUCTION);
    expect(state.warningMessage).toBe(FREIGHTER_SETUP_INSTRUCTION);
  });

  it("reports an error status with a warning when the detector throws", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const state = checkFreighterAvailability(() => {
      throw new Error("probe crashed");
    });
    expect(state.available).toBe(false);
    expect(state.status).toBe("error");
    expect(state.setupInstruction).toBe(FREIGHTER_SETUP_INSTRUCTION);
    expect(state.warningMessage).toBe(
      `Unable to verify wallet availability. ${FREIGHTER_SETUP_INSTRUCTION}`
    );
  });
});

describe("isFreighterUserRejected", () => {
  it("matches each rejection phrase", () => {
    expect(isFreighterUserRejected(new Error("User rejected the request"))).toBe(true);
    expect(isFreighterUserRejected(new Error("user DECLINED the signature"))).toBe(true);
    expect(isFreighterUserRejected(new Error("Request rejected by wallet"))).toBe(true);
    expect(isFreighterUserRejected(new Error("denied by the user"))).toBe(true);
  });

  it("does not match other errors or non-Error values", () => {
    expect(isFreighterUserRejected(new Error("network timeout"))).toBe(false);
    expect(isFreighterUserRejected("user rejected")).toBe(false);
    expect(isFreighterUserRejected({ message: "user rejected" })).toBe(false);
    expect(isFreighterUserRejected(null)).toBe(false);
  });
});
