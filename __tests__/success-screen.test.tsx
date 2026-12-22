// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));
vi.mock("@/app/components/Navbar", () => ({
  default: () => <div data-testid="navbar" />,
}));
vi.mock("@/app/lib/config", () => ({
  NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
}));

import SuccessScreen from "@/app/(app)/create/SuccessScreen";

describe("SuccessScreen", () => {
  it("shows configured network name and explorer link on known network", () => {
    render(<SuccessScreen txHash="abc123" escrowContractId="C123" />);
    expect(screen.getByTestId("success-network-copy").textContent).toContain("Stellar testnet");
    expect(screen.getByRole("link", { name: /View transaction on Stellar Expert/i })).toHaveAttribute(
      "href",
      "https://stellar.expert/explorer/testnet/tx/abc123"
    );
  });

  it("omits explorer link and names custom network when unknown", async () => {
    vi.resetModules();
    vi.doMock("next/navigation", () => ({ useRouter: () => ({ push }) }));
    vi.doMock("@/app/components/Navbar", () => ({ default: () => <div data-testid="navbar" /> }));
    vi.doMock("@/app/lib/config", () => ({ NETWORK_PASSPHRASE: "Custom Net" }));
    const { default: Screen } = await import("@/app/(app)/create/SuccessScreen");
    render(<Screen txHash="abc123" />);
    expect(screen.getByTestId("success-network-copy").textContent).toContain(
      "a custom Stellar network"
    );
    expect(screen.queryByRole("link", { name: /View transaction on Stellar Expert/i })).toBeNull();
  });
});
