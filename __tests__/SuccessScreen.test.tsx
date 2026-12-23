// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import SuccessScreen from "@/app/(app)/create/SuccessScreen";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/components/Navbar", () => ({ default: () => <div data-testid="navbar" /> }));
vi.mock("@/app/lib/config", () => ({
  NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
}));
vi.mock("@/app/lib/network", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/lib/network")>();
  return {
    ...actual,
    explorerTxUrl: (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`,
    networkProseName: () => "testnet",
  };
});

const TX_HASH = "txhash123";
const ESCROW = "CABCDEF1234567";

describe("SuccessScreen", () => {
  beforeEach(() => {
    push.mockClear();
  });

  it("shows the escrow address with a copy button when provided", () => {
    render(<SuccessScreen txHash={TX_HASH} escrowContractId={ESCROW} />);
    expect(screen.getByTestId("escrow-contract-id")).toHaveTextContent(ESCROW);
    expect(screen.getByRole("button", { name: "Copy escrow address" })).toBeInTheDocument();
  });

  it("links Go to Dashboard to the new job when escrow address is known", () => {
    render(<SuccessScreen txHash={TX_HASH} escrowContractId={ESCROW} />);
    fireEvent.click(screen.getByRole("button", { name: "Go to Dashboard" }));
    expect(push).toHaveBeenCalledWith(`/dashboard?job=${encodeURIComponent(ESCROW)}`);
  });

  it("falls back to the dashboard list when escrow address is not provided", () => {
    render(<SuccessScreen txHash={TX_HASH} />);
    expect(screen.queryByTestId("escrow-contract-id")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Go to Dashboard" }));
    expect(push).toHaveBeenCalledWith("/dashboard");
  });
});
