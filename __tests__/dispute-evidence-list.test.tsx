// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DisputeEvidenceList, {
  formatEvidenceTime,
  parseEvidenceResponse,
} from "@/app/components/DisputeEvidenceList";
import MilestoneCard from "@/app/components/MilestoneCard";
import { ToastProvider } from "@/app/context/ToastContext";
import evidenceFixture from "@/__tests__/fixtures/backend/dispute-evidence.json";

const CONTRACT_ID = "CAEXAMPLECONTRACTID";
const ME = evidenceFixture.data[0].submitter;
const HASH = evidenceFixture.data[0].evidenceHash;
const TX_HASH = evidenceFixture.data[0].txHash;

function jsonResponse(body: unknown, ok = true, status = ok ? 200 : 500) {
  return {
    ok,
    status,
    headers: { get: () => null },
    json: async () => body,
  } as unknown as Response;
}

function renderList(currentAddress: string | null = ME) {
  return render(
    <ToastProvider>
      <DisputeEvidenceList
        contractId={CONTRACT_ID}
        milestoneIndex={0}
        currentAddress={currentAddress}
      />
    </ToastProvider>
  );
}

describe("DisputeEvidenceList (#1107)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches only when expanded, then lists submitter, time, hash and tx link", async () => {
    fetchMock.mockResolvedValue(jsonResponse(evidenceFixture));
    renderList();

    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("dispute-evidence-toggle"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const url = String(fetchMock.mock.calls[0][0]);
    expect(decodeURIComponent(url)).toContain(`/api/disputes/${CONTRACT_ID}:0/evidence`);

    const rows = await screen.findAllByTestId("dispute-evidence-entry");
    expect(rows).toHaveLength(2);
    expect(screen.getByTestId("dispute-evidence-count")).toHaveTextContent("2 of 10");

    // First entry is the viewer's own: shortened submitter plus a "you" mark.
    expect(rows[0]).toHaveTextContent(`${ME.slice(0, 4)}…${ME.slice(-4)}`);
    expect(rows[0]).toHaveTextContent("(you)");
    expect(rows[0]).toHaveTextContent(formatEvidenceTime(evidenceFixture.data[0].timestamp));
    expect(rows[0]).toHaveTextContent(`${HASH.slice(0, 8)}…${HASH.slice(-8)}`);

    const txLink = screen.getByRole("link", { name: "View on Stellar Expert" });
    expect(txLink).toHaveAttribute("href", expect.stringContaining(TX_HASH ?? ""));
  });

  it("shows the loading state while the request is in flight", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderList();
    fireEvent.click(screen.getByTestId("dispute-evidence-toggle"));
    expect(screen.getByRole("status")).toHaveTextContent("Loading evidence…");
  });

  it("shows an empty state when nothing has been submitted", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ success: true, data: [] }));
    renderList(null);
    fireEvent.click(screen.getByTestId("dispute-evidence-toggle"));
    expect(
      await screen.findByText("No evidence has been submitted for this milestone yet.")
    ).toBeInTheDocument();
  });

  it("shows an error and retries successfully", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ success: false, error: "boom" }, false, 500))
      .mockResolvedValueOnce(jsonResponse(evidenceFixture));
    renderList(null);
    fireEvent.click(screen.getByTestId("dispute-evidence-toggle"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load the evidence for this milestone."
    );
    fireEvent.click(screen.getByTestId("dispute-evidence-retry"));
    expect(await screen.findAllByTestId("dispute-evidence-entry")).toHaveLength(2);
  });
});

describe("parseEvidenceResponse / formatEvidenceTime (#1107)", () => {
  it("accepts the backend envelope and snake_case fields", () => {
    const parsed = parseEvidenceResponse({
      success: true,
      data: [
        {
          evidence_hash: "abc",
          submitter_address: "GXYZ",
          timestamp: 1765700000,
          ledger_sequence: 42,
          tx_hash: "tx1",
        },
      ],
    });
    expect(parsed).toEqual([
      { evidenceHash: "abc", submitter: "GXYZ", timestamp: 1765700000, ledger: 42, txHash: "tx1" },
    ]);
  });

  it("formats epoch seconds in UTC and unknown times", () => {
    expect(formatEvidenceTime(1765700000)).toMatch(/2025/);
    expect(formatEvidenceTime(null)).toBe("Unknown time");
  });
});

describe("MilestoneCard evidence list gating (#1107)", () => {
  const idle = { phase: "idle" as const, error: null, txHash: null };
  const cardProps = {
    isClient: false,
    isFreelancer: false,
    partialReleaseState: idle,
    claimAutoReleaseState: idle,
    isPartialReleasePending: false,
    isClaimAutoReleasePending: false,
  };

  it("shows the list only on Disputed milestones with a contract id", () => {
    const { rerender } = render(
      <ToastProvider>
        <MilestoneCard
          {...cardProps}
          milestone={{ index: 0, amount: "100", status: "Disputed" }}
          contractId={CONTRACT_ID}
          currentAddress={ME}
        />
      </ToastProvider>
    );
    expect(screen.getByTestId("dispute-evidence-toggle")).toBeInTheDocument();

    rerender(
      <ToastProvider>
        <MilestoneCard
          {...cardProps}
          milestone={{ index: 0, amount: "100", status: "Pending" }}
          contractId={CONTRACT_ID}
          currentAddress={ME}
        />
      </ToastProvider>
    );
    expect(screen.queryByTestId("dispute-evidence-toggle")).not.toBeInTheDocument();

    rerender(
      <ToastProvider>
        <MilestoneCard
          {...cardProps}
          milestone={{ index: 0, amount: "100", status: "Disputed" }}
          currentAddress={ME}
        />
      </ToastProvider>
    );
    expect(screen.queryByTestId("dispute-evidence-toggle")).not.toBeInTheDocument();
  });
});
