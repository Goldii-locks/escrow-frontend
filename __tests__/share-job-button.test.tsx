import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrKey } from "@stellar/stellar-sdk";
import ShareJobButton, { buildJobShareUrl } from "@/app/components/ShareJobButton";
import Toast from "@/app/components/Toast";
import { ToastProvider } from "@/app/context/ToastContext";

const CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 7));
const EXPECTED_URL = `https://milestonepay.app/job?c=${CONTRACT_ID}`;

describe("ShareJobButton (#1120)", () => {
  const writeText = vi.fn();
  const share = vi.fn();

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://milestonepay.app");
    writeText.mockReset().mockResolvedValue(undefined);
    share.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("builds the exact public job URL for a fixed contract id", () => {
    expect(buildJobShareUrl(CONTRACT_ID)).toBe(EXPECTED_URL);
  });

  it("copies the exact job URL with an accessible name and confirmation toast", async () => {
    render(
      <ToastProvider>
        <ShareJobButton contractId={CONTRACT_ID} />
        <Toast />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Share link to this job" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(EXPECTED_URL));
    expect(share).not.toHaveBeenCalled();
    expect(await screen.findByRole("status")).toHaveTextContent("Job link copied to clipboard");
  });

  it("offers the share sheet when navigator.share exists", async () => {
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    render(
      <ToastProvider>
        <ShareJobButton contractId={CONTRACT_ID} />
        <Toast />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Share link to this job" }));

    await waitFor(() =>
      expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: EXPECTED_URL }))
    );
    expect(writeText).not.toHaveBeenCalled();
  });

  it("treats dismissing the share sheet as a no-op, not an error", async () => {
    share.mockRejectedValue(new DOMException("closed", "AbortError"));
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    render(
      <ToastProvider>
        <ShareJobButton contractId={CONTRACT_ID} />
        <Toast />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Share link to this job" }));

    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
