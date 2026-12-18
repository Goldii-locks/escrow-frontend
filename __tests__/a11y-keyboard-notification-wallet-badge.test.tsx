// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import WalletBadge from "@/app/components/WalletBadge";

describe("WalletBadge keyboard access", () => {
  it("is focusable and activates with Enter when onClick is set", () => {
    const onClick = vi.fn();
    render(<WalletBadge address="GABC" onClick={onClick} />);
    const el = screen.getByRole("button");
    expect(el.tabIndex).toBe(0);
    fireEvent.keyDown(el, { key: "Enter" });
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it("is not focusable without onClick", () => {
    render(<WalletBadge address="GABC" />);
    expect(screen.getByRole("status").getAttribute("tabindex")).toBeNull();
  });
});
