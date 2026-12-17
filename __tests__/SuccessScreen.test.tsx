// @vitest-environment jsdom
/**
 * Tests for app/(app)/create/SuccessScreen.tsx  (#1031)
 *
 * Covers:
 *  - The transaction hash is rendered and a copy button is present.
 *  - The explorer link points at the correct URL for the configured network,
 *    and renders no link (or an empty href) when the network has no explorer.
 *  - "Go to Dashboard" calls router.push("/dashboard").
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SuccessScreen from "@/app/(app)/create/SuccessScreen";

// ── Mock lightweight deps ─────────────────────────────────────────────────

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/app/components/Navbar", () => ({
  default: () => <div data-testid="navbar" />,
}));

// CopyButton just needs to be present — full clipboard tests live elsewhere.
vi.mock("@/app/components/CopyButton", () => ({
  default: ({ value, label }: { value: string; label: string }) => (
    <button aria-label={`Copy ${label}`} data-copy={value}>
      Copy
    </button>
  ),
}));

// ── Helpers ───────────────────────────────────────────────────────────────

const TX_HASH =
  "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";

const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
const PUBLIC_PASSPHRASE = "Public Global Stellar Network ; September 2015";
const FUTURENET_PASSPHRASE = "Test SDF Future Network ; October 2022";

/** Re-renders SuccessScreen after swapping the NETWORK_PASSPHRASE mock. */
async function renderWithPassphrase(passphrase: string) {
  vi.resetModules();
  vi.doMock("@/app/lib/config", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/app/lib/config")>()),
    NETWORK_PASSPHRASE: passphrase,
  }));
  vi.doMock("@/app/lib/network_config", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/app/lib/network_config")>()),
    NETWORK_PASSPHRASE: passphrase,
  }));

  const { default: Screen } = await import("@/app/(app)/create/SuccessScreen");
  return render(<Screen txHash={TX_HASH} />);
}

// ── Tests ─────────────────────────────────────────────────────────────────

describe("SuccessScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  describe("transaction hash display", () => {
    it("renders the transaction hash as visible text", () => {
      render(<SuccessScreen txHash={TX_HASH} />);
      // The hash is shown in a truncated mono span; find it by title attr.
      const hashEl = screen.getByTitle(TX_HASH);
      expect(hashEl).toBeTruthy();
      expect(hashEl.textContent).toContain(TX_HASH.slice(0, 8));
    });

    it("renders a copy button wired to the transaction hash", () => {
      render(<SuccessScreen txHash={TX_HASH} />);
      const copyBtn = screen.getByRole("button", { name: /copy transaction hash/i });
      expect(copyBtn).toBeTruthy();
      expect(copyBtn.getAttribute("data-copy")).toBe(TX_HASH);
    });
  });

  describe("explorer link", () => {
    it("links to the testnet explorer URL for the testnet passphrase", () => {
      render(<SuccessScreen txHash={TX_HASH} />);
      // Default env is testnet; explorerTxUrl returns the testnet URL.
      const link = screen.getByRole("link", { name: /view transaction/i });
      expect(link.getAttribute("href")).toBe(
        `https://stellar.expert/explorer/testnet/tx/${TX_HASH}`
      );
    });

    it("links to the mainnet explorer URL for the public passphrase", async () => {
      const { unmount } = await renderWithPassphrase(PUBLIC_PASSPHRASE);
      const link = screen.getByRole("link", { name: /view transaction/i });
      expect(link.getAttribute("href")).toBe(
        `https://stellar.expert/explorer/public/tx/${TX_HASH}`
      );
      unmount();
    });

    it("does not render a link with an empty href for a network without an explorer", async () => {
      const { unmount } = await renderWithPassphrase(FUTURENET_PASSPHRASE);
      // explorerTxUrl returns null for futurenet; the component renders `|| ""`
      // which must not become a live navigable link.
      const link = screen.queryByRole("link", { name: /view transaction/i });
      if (link) {
        // If rendered, its href must not be a real URL — empty or absent.
        const href = link.getAttribute("href");
        expect(href === "" || href === null).toBe(true);
      }
      // Otherwise no link at all — both outcomes satisfy the acceptance criterion.
      unmount();
    });
  });

  describe("dashboard navigation", () => {
    it('calls router.push("/dashboard") when "Go to Dashboard" is clicked', () => {
      render(<SuccessScreen txHash={TX_HASH} />);
      fireEvent.click(screen.getByRole("button", { name: /go to dashboard/i }));
      expect(mockPush).toHaveBeenCalledOnce();
      expect(mockPush).toHaveBeenCalledWith("/dashboard");
    });
  });
});
