// @vitest-environment jsdom
/**
 * Verifies that the Navbar renders the Admin link when the connected wallet
 * is the contract admin, and hides it otherwise.
 *
 * Uses the same stubs as admin-page-admin-check.test.tsx: useIsAdmin is NOT
 * mocked here so the real useIsAdmin → fetchAdminAddress → get_escrow_state
 * path is exercised from the Navbar component.
 */
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Navbar from "@/app/components/Navbar";
import { ADMIN_QUERY_METHOD } from "@/app/lib/admin";

const ADMIN = "G" + "A".repeat(55);
const OTHER = "G" + "B".repeat(55);

const mockUseWallet = vi.fn();

vi.mock("@/app/context/WalletContext", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("@/app/context/WalletContext");
  return {
    ...actual,
    useWallet: () => mockUseWallet(),
  };
});

vi.mock("@/app/context/ToastContext", () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

/** Stubs fetch to return ADMIN as the contract admin from get_escrow_state. */
function stubAdminBackend(adminAddress: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body ?? "{}")) as Record<string, unknown>;
        if (body.method === ADMIN_QUERY_METHOD) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                contractId: "CCONTRACT",
                method: ADMIN_QUERY_METHOD,
                result: { admin: adminAddress, job: { funded: false } },
              },
            }),
          };
        }
      }
      // Any other fetch (e.g. is_paused) returns a minimal valid success.
      return { ok: true, status: 200, json: async () => ({ success: true, data: {} }) };
    })
  );
}

/** Stubs fetch to return a 400 for get_escrow_state (backend not yet updated). */
function stubUnsupportedBackend() {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ success: false, error: "Unsupported query method" }),
    })
  );
}

const baseWallet = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  isConnecting: false,
  networkMismatchMessage: null,
  selectedWalletId: "freighter" as const,
  setSelectedWalletId: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchAdminAddress — real backend response shapes", () => {
  it("returns the admin from the full { success, data: { contractId, method, result } } envelope", async () => {
    stubAdminBackend(ADMIN);
    const { fetchAdminAddress } = await import("@/app/lib/admin");
    const result = await fetchAdminAddress("CCONTRACT");
    expect(result).toBe(ADMIN);
  });

  it("returns null on a 400 { success: false, error: 'Unsupported query method' } response", async () => {
    stubUnsupportedBackend();
    // Reset module so the stub is picked up fresh.
    vi.resetModules();
    const { fetchAdminAddress } = await import("@/app/lib/admin");
    const result = await fetchAdminAddress("CCONTRACT");
    expect(result).toBeNull();
  });
});

describe("Navbar Admin link — driven by real useIsAdmin + fetchAdminAddress", () => {
  it("shows the Admin link when the connected wallet matches the contract admin", async () => {
    stubAdminBackend(ADMIN);
    mockUseWallet.mockReturnValue({ ...baseWallet, address: ADMIN });

    render(<Navbar />);

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Admin" })).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Admin" })).toHaveAttribute("href", "/admin");
  });

  it("hides the Admin link when the connected wallet is not the contract admin", async () => {
    stubAdminBackend(ADMIN);
    mockUseWallet.mockReturnValue({ ...baseWallet, address: OTHER });

    render(<Navbar />);

    // Allow async admin lookup to settle.
    await waitFor(() => {
      // The disconnect button is always present for connected wallets.
      expect(screen.getByRole("button", { name: "Disconnect" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  });

  it("hides the Admin link when the backend returns 400 (unsupported method)", async () => {
    stubUnsupportedBackend();
    mockUseWallet.mockReturnValue({ ...baseWallet, address: ADMIN });

    render(<Navbar />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Disconnect" })).toBeInTheDocument();
    });
    // isAdmin returns "error" on null fetchAdminAddress; Navbar only shows
    // the link when status === "admin".
    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
  });

  it("hides the Admin link when no wallet is connected", () => {
    mockUseWallet.mockReturnValue({ ...baseWallet, address: null });

    render(<Navbar />);

    expect(screen.queryByRole("link", { name: "Admin" })).not.toBeInTheDocument();
    // Connect Wallet button should be visible instead.
    expect(screen.getByRole("button", { name: "Connect Wallet" })).toBeInTheDocument();
  });
});
