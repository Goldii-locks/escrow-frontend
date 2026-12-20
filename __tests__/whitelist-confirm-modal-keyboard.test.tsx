// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WhitelistConfirmModal from "@/app/components/WhitelistConfirmModal";
import type { WhitelistAction } from "@/app/lib/admin_whitelist_panel";

vi.mock("@/app/lib/config", () => ({
  CONTRACT_ID: "CTEST",
  NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
}));

vi.mock("@/app/lib/network", () => ({
  networkLabel: (p: string) => p,
  truncateContractId: (id: string) => id,
}));

const ACTION: WhitelistAction = { kind: "add", token: "CABC123" };

describe("WhitelistConfirmModal keyboard handling (#1049)", () => {
  let onCancel: () => void;
  let onConfirm: (action: WhitelistAction) => void;

  beforeEach(() => {
    onCancel = vi.fn<() => void>();
    onConfirm = vi.fn<(action: WhitelistAction) => void>();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("calls onCancel when Escape is pressed", async () => {
    const user = userEvent.setup();
    render(
      <WhitelistConfirmModal action={ACTION} onCancel={onCancel} onConfirm={onConfirm} />
    );
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("does not call onCancel on Escape when isInFlight is true", async () => {
    const user = userEvent.setup();
    render(
      <WhitelistConfirmModal
        action={ACTION}
        onCancel={onCancel}
        onConfirm={onConfirm}
        isInFlight={true}
      />
    );
    await user.keyboard("{Escape}");
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("Tab cycles focus within the dialog", async () => {
    const user = userEvent.setup();
    render(
      <WhitelistConfirmModal action={ACTION} onCancel={onCancel} onConfirm={onConfirm} />
    );
    const dialog = screen.getByRole("dialog");
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled])'
      )
    );
    // There are interactive elements inside the dialog.
    expect(focusable.length).toBeGreaterThan(0);

    // Tab through all focusable elements; none should land outside the dialog.
    for (let i = 0; i < focusable.length + 1; i++) {
      await user.tab();
      if (document.activeElement) {
        expect(dialog.contains(document.activeElement)).toBe(true);
      }
    }
  });
});
