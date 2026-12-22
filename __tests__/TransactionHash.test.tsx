// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import TransactionHash from "@/app/components/TransactionHash";
import { NETWORK_PASSPHRASES } from "@/app/lib/network_config";

const TX_HASH = "abc123def456";

describe("TransactionHash", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("always shows the hash and shows explorer link when a URL is available", () => {
    render(<TransactionHash txHash={TX_HASH} passphrase={NETWORK_PASSPHRASES.TESTNET} />);
    expect(screen.getByTestId("transaction-hash-value")).toHaveTextContent(TX_HASH);
    const link = screen.getByRole("link", { name: "View on Stellar Expert" });
    expect(link).toHaveAttribute("href", `https://stellar.expert/explorer/testnet/tx/${TX_HASH}`);
  });

  it("opens the explorer link in a new tab with safe rel", () => {
    render(<TransactionHash txHash={TX_HASH} passphrase={NETWORK_PASSPHRASES.TESTNET} />);
    const link = screen.getByRole("link", { name: "View on Stellar Expert" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("hides explorer link when no URL is available for the passphrase", () => {
    render(<TransactionHash txHash={TX_HASH} passphrase="Custom Network" />);
    expect(screen.getByTestId("transaction-hash-value")).toHaveTextContent(TX_HASH);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("copies the hash to clipboard and shows Copied", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<TransactionHash txHash={TX_HASH} passphrase={NETWORK_PASSPHRASES.TESTNET} />);

    fireEvent.click(screen.getByRole("button", { name: "Copy transaction hash" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(TX_HASH);
      expect(screen.getByRole("button", { name: "Copy transaction hash" })).toHaveTextContent(
        "Copied"
      );
    });
  });

  it("leaves label unchanged when clipboard write rejects", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<TransactionHash txHash={TX_HASH} passphrase={NETWORK_PASSPHRASES.TESTNET} />);

    fireEvent.click(screen.getByRole("button", { name: "Copy transaction hash" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(TX_HASH);
    });
    expect(screen.getByRole("button", { name: "Copy transaction hash" })).toHaveTextContent(
      "Copy hash"
    );
  });

  it("does not throw when navigator.clipboard is undefined", async () => {
    vi.stubGlobal("navigator", {});
    render(<TransactionHash txHash={TX_HASH} passphrase={NETWORK_PASSPHRASES.TESTNET} />);

    expect(() =>
      fireEvent.click(screen.getByRole("button", { name: "Copy transaction hash" }))
    ).not.toThrow();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Copy transaction hash" })).toHaveTextContent(
        "Copy hash"
      );
    });
  });
});
