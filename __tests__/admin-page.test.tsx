// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminPage from "@/app/(app)/admin/page";

const mockUseWallet = vi.fn();
const mockIsAdmin = vi.fn();
const mockRetryAdminCheck = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/app/components/Navbar", () => ({
  default: () => <div data-testid="navbar">Navbar</div>,
}));

vi.mock("@/app/context/WalletContext", () => ({
  useWallet: () => mockUseWallet(),
}));

vi.mock("@/app/hooks/useIsAdmin", () => ({
  useIsAdmin: () => mockIsAdmin(),
}));

function stubFetch(body: unknown, ok = true) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok,
      json: async () => body,
    })
  );
}

describe("AdminPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("prompts wallet connection when not connected", () => {
    mockUseWallet.mockReturnValue({
      address: null,
      signTransaction: vi.fn(),
    });
    mockIsAdmin.mockReturnValue({ status: "not-admin" });

    render(<AdminPage />);

    expect(screen.getByText(/connect your wallet to manage the whitelist/i)).toBeInTheDocument();
  });

  it("shows loading spinner while checking admin status", () => {
    mockUseWallet.mockReturnValue({
      address: "GCLIENT123",
      signTransaction: vi.fn(),
    });
    mockIsAdmin.mockReturnValue({ status: "loading" });

    render(<AdminPage />);

    expect(screen.getByText(/verifying admin access/i)).toBeInTheDocument();
  });

  it("shows access denied for non-admin users", () => {
    mockUseWallet.mockReturnValue({
      address: "GCLIENT123",
      signTransaction: vi.fn(),
    });
    mockIsAdmin.mockReturnValue({ status: "not-admin" });

    render(<AdminPage />);

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/access denied/i)).toBeInTheDocument();
    expect(screen.getByText(/this page is restricted to the contract admin/i)).toBeInTheDocument();
  });

  it("shows a retryable error when the admin lookup fails", () => {
    mockUseWallet.mockReturnValue({
      address: "GCLIENT123",
      signTransaction: vi.fn(),
    });
    mockIsAdmin.mockReturnValue({ status: "error", retry: mockRetryAdminCheck });

    render(<AdminPage />);

    expect(screen.getByTestId("admin-access-error")).toBeInTheDocument();
    expect(screen.getByText(/unable to verify admin access/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(mockRetryAdminCheck).toHaveBeenCalledOnce();
    expect(screen.queryByTestId("admin-access-denied")).not.toBeInTheDocument();
  });

  it("renders admin form and whitelist for admin users", async () => {
    mockUseWallet.mockReturnValue({
      address: "GADMIN123",
      signTransaction: vi.fn(),
    });
    mockIsAdmin.mockReturnValue({ status: "admin" });
    stubFetch({ success: true, data: ["CTOKEN1", "CTOKEN2"] });

    render(<AdminPage />);

    await waitFor(() => {
      expect(screen.getByLabelText(/token contract address/i)).toBeInTheDocument();
      expect(screen.getByText("CTOKEN1")).toBeInTheDocument();
      expect(screen.getByText("CTOKEN2")).toBeInTheDocument();
    });
  });

  it("shows empty state when no tokens are whitelisted", async () => {
    mockUseWallet.mockReturnValue({
      address: "GADMIN123",
      signTransaction: vi.fn(),
    });
    mockIsAdmin.mockReturnValue({ status: "admin" });
    stubFetch({ success: true, data: [] });

    render(<AdminPage />);

    await waitFor(() => {
      expect(screen.getByText(/no whitelisted tokens found/i)).toBeInTheDocument();
    });
  });

  it("handles fetch error gracefully", async () => {
    mockUseWallet.mockReturnValue({
      address: "GADMIN123",
      signTransaction: vi.fn(),
    });
    mockIsAdmin.mockReturnValue({ status: "admin" });
    stubFetch({ error: "Backend error" }, false);

    render(<AdminPage />);

    await waitFor(() => {
      expect(
        screen.getByText(/backend error|could not connect to backend to load whitelist/i)
      ).toBeInTheDocument();
    });
  });

  it("renders add token form with proper labels", async () => {
    mockUseWallet.mockReturnValue({
      address: "GADMIN123",
      signTransaction: vi.fn(),
    });
    mockIsAdmin.mockReturnValue({ status: "admin" });
    stubFetch({ success: true, data: [] });

    render(<AdminPage />);

    await waitFor(() => {
      expect(screen.getByLabelText(/token contract address/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /add to whitelist/i })).toBeInTheDocument();
    });
  });

  it("renders remove buttons for each token", async () => {
    mockUseWallet.mockReturnValue({
      address: "GADMIN123",
      signTransaction: vi.fn(),
    });
    mockIsAdmin.mockReturnValue({ status: "admin" });
    stubFetch({ success: true, data: ["CTOKEN1", "CTOKEN2"] });

    render(<AdminPage />);

    await waitFor(() => {
      const removeButtons = screen.getAllByRole("button", { name: /remove/i });
      expect(removeButtons).toHaveLength(2);
    });
  });

  describe("access gate (Issue #430)", () => {
    it("never renders the whitelist form or fetches for unauthorized wallets", () => {
      mockUseWallet.mockReturnValue({ address: "GCLIENT123", signTransaction: vi.fn() });
      mockIsAdmin.mockReturnValue({ status: "not-admin" });
      stubFetch({ success: true, data: ["CTOKEN1"] });

      render(<AdminPage />);

      expect(screen.getByTestId("admin-access-denied")).toBeInTheDocument();
      expect(screen.queryByLabelText(/token contract address/i)).not.toBeInTheDocument();
      expect(screen.queryByText("CTOKEN1")).not.toBeInTheDocument();
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("loading skeletons (Issue #431)", () => {
    it("shows the panel skeleton while admin access is verified", () => {
      mockUseWallet.mockReturnValue({ address: "GADMIN123", signTransaction: vi.fn() });
      mockIsAdmin.mockReturnValue({ status: "loading" });

      render(<AdminPage />);

      const skeleton = screen.getByTestId("admin-whitelist-skeleton");
      expect(skeleton).toHaveAttribute("aria-busy", "true");
      expect(screen.getByTestId("admin-whitelist-skeleton-form")).toBeInTheDocument();
      expect(screen.queryByTestId("admin-access-denied")).not.toBeInTheDocument();
    });

    it("shows row placeholders while the whitelist loads, then swaps in tokens", async () => {
      mockUseWallet.mockReturnValue({ address: "GADMIN123", signTransaction: vi.fn() });
      mockIsAdmin.mockReturnValue({ status: "admin" });
      stubFetch({ success: true, data: ["CTOKEN1"] });

      render(<AdminPage />);

      expect(screen.getAllByTestId("admin-whitelist-skeleton-row").length).toBeGreaterThan(0);
      await waitFor(() => expect(screen.getByText("CTOKEN1")).toBeInTheDocument());
      expect(screen.queryByTestId("admin-whitelist-skeleton")).not.toBeInTheDocument();
    });
  });
  describe("funded escrow whitelist lock (Issue #659)", () => {
    function stubFetchByMethod(funded: boolean) {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(async (url: string) => ({
          ok: true,
          json: async () =>
            url.includes("/whitelist")
              ? { success: true, data: ["CTOKEN1"] }
              : { success: true, data: { funded } },
        }))
      );
    }

    beforeEach(() => {
      mockUseWallet.mockReturnValue({
        address: "GADMIN123",
        signTransaction: vi.fn(),
      });
      mockIsAdmin.mockReturnValue({ status: "admin" });
    });

    it("disables add and remove with an explanation when the escrow is funded", async () => {
      stubFetchByMethod(true);
      render(<AdminPage />);

      await waitFor(() =>
        expect(screen.getByTestId("whitelist-locked-notice")).toBeInTheDocument()
      );
      expect(screen.getByTestId("escrow-funded-status")).toHaveTextContent("Funded");
      fireEvent.change(screen.getByLabelText(/token contract address/i), {
        target: { value: "CNEWTOKEN" },
      });
      expect(screen.getByRole("button", { name: /add to whitelist/i })).toBeDisabled();
      expect(screen.getByRole("button", { name: /remove/i })).toBeDisabled();
    });

    it("keeps the actions enabled when the escrow is not funded", async () => {
      stubFetchByMethod(false);
      render(<AdminPage />);

      await waitFor(() =>
        expect(screen.getByTestId("escrow-funded-status")).toHaveTextContent("Not funded")
      );
      expect(screen.queryByTestId("whitelist-locked-notice")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /remove/i })).toBeEnabled();
    });
  });
});
