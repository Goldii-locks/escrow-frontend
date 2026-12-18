// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrKey } from "@stellar/stellar-sdk";
import type { ActionState } from "@/app/hooks/useActionStates";

const previewSweepExcess = vi.fn();
const validateTokenContract = vi.fn();

vi.mock("@/app/lib/sweep_excess", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/sweep_excess")>()),
  previewSweepExcess: (...args: unknown[]) => previewSweepExcess(...args),
}));

vi.mock("@/app/lib/token_validation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/token_validation")>()),
  validateTokenContract: (...args: unknown[]) => validateTokenContract(...args),
}));

import RecoverExcessFunds from "@/app/components/RecoverExcessFunds";
import { NOTHING_TO_SWEEP_MESSAGE } from "@/app/lib/sweep_excess";

const ESCROW = "CDD5WKK3WT3QVKXMXTJNDIXE4T73FK6GGXDSD6UTJAH6YYZU52SQ4MUH";
const CLIENT = "GAODBHVR63Z56MVQRBEJSYM2H5423LJ4WAPUUBOFG4JYY72S6ROKVZRX";
const JOB_TOKEN = StrKey.encodeContract(Buffer.alloc(32, 1));
const OTHER_TOKEN = StrKey.encodeContract(Buffer.alloc(32, 2));
const TOKEN_B = StrKey.encodeContract(Buffer.alloc(32, 3));

const idle: ActionState = { phase: "idle", error: null, txHash: null };

function renderPanel(overrides: Partial<React.ComponentProps<typeof RecoverExcessFunds>> = {}) {
  const onSweep = vi.fn<(token: string) => Promise<string | null>>().mockResolvedValue("txhash");
  const props: React.ComponentProps<typeof RecoverExcessFunds> = {
    contractId: ESCROW,
    clientAddress: CLIENT,
    jobToken: JOB_TOKEN,
    jobTokenSymbol: "XLM",
    jobTokenDecimals: 7,
    onSweep,
    getSweepState: () => idle,
    isSweepPending: () => false,
    ...overrides,
  };
  return { ...render(<RecoverExcessFunds {...props} />), props };
}

/** Routes previews by token so job-token and other-token checks stay independent. */
function previewByToken(byToken: Record<string, unknown>) {
  previewSweepExcess.mockImplementation(
    async (_c: string, _u: string, token: string) => byToken[token] ?? { status: "nothing" }
  );
}

async function openOtherForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByTestId("sweep-other-toggle"));
  return screen.getByTestId("sweep-other-input");
}

describe("RecoverExcessFunds (#1048)", () => {
  beforeEach(() => {
    previewSweepExcess.mockReset();
    validateTokenContract.mockReset();
    validateTokenContract.mockResolvedValue({ valid: true, symbol: "USDC", decimals: 7 });
  });

  describe("job token", () => {
    it("shows the recoverable amount when there is a surplus", async () => {
      previewByToken({ [JOB_TOKEN]: { status: "available", amount: BigInt(25_000_000) } });
      renderPanel();

      expect(await screen.findByTestId("sweep-amount-job")).toHaveTextContent("2.5 XLM");
      expect(previewSweepExcess).toHaveBeenCalledWith(ESCROW, CLIENT, JOB_TOKEN);
    });

    it("shows nothing when there is no surplus", async () => {
      previewByToken({ [JOB_TOKEN]: { status: "nothing" } });
      renderPanel();

      await waitFor(() => expect(previewSweepExcess).toHaveBeenCalled());
      expect(screen.queryByText("Recover excess funds")).not.toBeInTheDocument();
      expect(screen.queryByTestId("sweep-amount-job")).not.toBeInTheDocument();
      expect(screen.queryByTestId("sweep-button-job")).not.toBeInTheDocument();
    });

    it("does not check anything without a job token", () => {
      renderPanel({ jobToken: null });

      expect(previewSweepExcess).not.toHaveBeenCalled();
      expect(screen.queryByTestId("sweep-button-job")).not.toBeInTheDocument();
    });
  });

  describe("confirmation", () => {
    it("asks for confirmation before calling onSweep", async () => {
      const user = userEvent.setup();
      previewByToken({ [JOB_TOKEN]: { status: "available", amount: BigInt(25_000_000) } });
      const { props } = renderPanel();

      await user.click(await screen.findByTestId("sweep-button-job"));

      expect(screen.getByTestId("sweep-confirm-job")).toHaveTextContent("Recover 2.5 XLM");
      expect(props.onSweep).not.toHaveBeenCalled();

      await user.click(screen.getByTestId("sweep-confirm-job-button"));
      expect(props.onSweep).toHaveBeenCalledWith(JOB_TOKEN);
    });

    it("Cancel closes the confirmation without calling onSweep", async () => {
      const user = userEvent.setup();
      previewByToken({ [JOB_TOKEN]: { status: "available", amount: BigInt(25_000_000) } });
      const { props } = renderPanel();

      await user.click(await screen.findByTestId("sweep-button-job"));
      await user.click(screen.getByRole("button", { name: "Cancel" }));

      expect(screen.queryByTestId("sweep-confirm-job")).not.toBeInTheDocument();
      expect(screen.getByTestId("sweep-button-job")).toBeInTheDocument();
      expect(props.onSweep).not.toHaveBeenCalled();
    });

    it("re-checks the job token after a successful sweep", async () => {
      const user = userEvent.setup();
      previewSweepExcess
        .mockResolvedValueOnce({ status: "available", amount: BigInt(25_000_000) })
        .mockResolvedValue({ status: "nothing" });
      renderPanel();

      await user.click(await screen.findByTestId("sweep-button-job"));
      await user.click(screen.getByTestId("sweep-confirm-job-button"));

      await waitFor(() => expect(screen.queryByTestId("sweep-amount-job")).not.toBeInTheDocument());
      expect(previewSweepExcess).toHaveBeenCalledTimes(2);
    });

    it("does not re-check when the sweep is not submitted", async () => {
      const user = userEvent.setup();
      previewByToken({ [JOB_TOKEN]: { status: "available", amount: BigInt(25_000_000) } });
      renderPanel({ onSweep: vi.fn().mockResolvedValue(null) });

      await user.click(await screen.findByTestId("sweep-button-job"));
      await user.click(screen.getByTestId("sweep-confirm-job-button"));

      expect(await screen.findByTestId("sweep-amount-job")).toHaveTextContent("2.5 XLM");
      expect(previewSweepExcess).toHaveBeenCalledTimes(1);
    });
  });

  describe("other token form", () => {
    it("rejects an empty or invalid address without checking", async () => {
      const user = userEvent.setup();
      previewByToken({});
      renderPanel({ jobToken: null });
      const input = await openOtherForm(user);

      await user.click(screen.getByTestId("sweep-other-check"));
      expect(screen.getByRole("alert")).toHaveTextContent("Enter a token contract address.");
      expect(input).toHaveAttribute("aria-invalid", "true");

      await user.type(input, "not-a-token");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      await user.click(screen.getByTestId("sweep-other-check"));
      expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid token contract address");

      expect(previewSweepExcess).not.toHaveBeenCalled();
      expect(validateTokenContract).not.toHaveBeenCalled();
    });

    it("shows the nothing-to-recover message", async () => {
      const user = userEvent.setup();
      previewByToken({ [OTHER_TOKEN]: { status: "nothing" } });
      renderPanel({ jobToken: null });

      await user.type(await openOtherForm(user), OTHER_TOKEN);
      await user.click(screen.getByTestId("sweep-other-check"));

      expect(await screen.findByTestId("sweep-other-nothing")).toHaveTextContent(
        NOTHING_TO_SWEEP_MESSAGE
      );
      expect(screen.queryByTestId("sweep-button-other")).not.toBeInTheDocument();
    });

    it("shows a preview error", async () => {
      const user = userEvent.setup();
      previewByToken({ [OTHER_TOKEN]: { status: "error", message: "RPC unavailable." } });
      renderPanel({ jobToken: null });

      await user.type(await openOtherForm(user), OTHER_TOKEN);
      await user.click(screen.getByTestId("sweep-other-check"));

      expect(await screen.findByRole("alert")).toHaveTextContent("RPC unavailable.");
    });

    it("shows the available amount with the token's symbol and decimals", async () => {
      const user = userEvent.setup();
      previewByToken({ [OTHER_TOKEN]: { status: "available", amount: BigInt(1_500_000) } });
      validateTokenContract.mockResolvedValue({ valid: true, symbol: "USDC", decimals: 6 });
      renderPanel({ jobToken: null });

      await user.type(await openOtherForm(user), `  ${OTHER_TOKEN}  `);
      await user.click(screen.getByTestId("sweep-other-check"));

      expect(await screen.findByTestId("sweep-amount-other")).toHaveTextContent("1.5 USDC");
      expect(previewSweepExcess).toHaveBeenCalledWith(ESCROW, CLIENT, OTHER_TOKEN);
      expect(validateTokenContract).toHaveBeenCalledWith(OTHER_TOKEN);
    });

    it("falls back to raw base units when the token metadata is unknown", async () => {
      const user = userEvent.setup();
      previewByToken({ [OTHER_TOKEN]: { status: "available", amount: BigInt(1500) } });
      validateTokenContract.mockResolvedValue({ valid: false });
      renderPanel({ jobToken: null });

      await user.type(await openOtherForm(user), OTHER_TOKEN);
      await user.click(screen.getByTestId("sweep-other-check"));

      expect(await screen.findByTestId("sweep-amount-other")).toHaveTextContent("1,500 units");
    });

    it("refreshes the amount after a successful sweep", async () => {
      const user = userEvent.setup();
      previewSweepExcess
        .mockResolvedValueOnce({ status: "available", amount: BigInt(1_500_000) })
        .mockResolvedValue({ status: "nothing" });
      validateTokenContract.mockResolvedValue({ valid: true, symbol: "USDC", decimals: 6 });
      const { props } = renderPanel({ jobToken: null });

      await user.type(await openOtherForm(user), OTHER_TOKEN);
      await user.click(screen.getByTestId("sweep-other-check"));
      await user.click(await screen.findByTestId("sweep-button-other"));
      await user.click(screen.getByTestId("sweep-confirm-other-button"));

      expect(props.onSweep).toHaveBeenCalledWith(OTHER_TOKEN);
      expect(await screen.findByTestId("sweep-other-nothing")).toBeInTheDocument();
      expect(previewSweepExcess).toHaveBeenCalledTimes(2);
    });
  });

  // ── race-condition tests (#1045) ────────────────────────────────────────────

  describe("stale-result race (#1045)", () => {
    /** Creates a manually-controlled deferred promise. */
    function deferred<T>() {
      let resolve!: (value: T) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    }

    beforeEach(() => {
      validateTokenContract.mockResolvedValue({ valid: true, symbol: "USDC", decimals: 6 });
    });

    it("test 1 — edit-during-check: resolving a stale promise must not show the amount", async () => {
      const user = userEvent.setup();
      renderPanel({ jobToken: null });
      const input = await openOtherForm(user);

      // Type address A, start the check with a held-open preview promise.
      const deferredA = deferred<{ status: "available"; amount: bigint }>();
      previewSweepExcess.mockReturnValueOnce(deferredA.promise);

      await user.type(input, OTHER_TOKEN);
      await user.click(screen.getByTestId("sweep-other-check"));

      // Edit input to address B while A's promise is still pending.
      await user.clear(input);
      await user.type(input, TOKEN_B);

      // Now resolve A's stale promise.
      await act(async () => {
        deferredA.resolve({ status: "available", amount: BigInt(9_000_000) });
        await Promise.resolve();
        await Promise.resolve();
      });

      // The recoverable amount must NOT be rendered.
      expect(screen.queryByTestId("sweep-amount-other")).not.toBeInTheDocument();
      expect(screen.queryByTestId("sweep-confirm-other")).not.toBeInTheDocument();
    });

    it("test 2 — control case: unedited check shows the amount (happy path not broken)", async () => {
      const user = userEvent.setup();
      previewSweepExcess.mockResolvedValue({ status: "available", amount: BigInt(1_500_000) });
      validateTokenContract.mockResolvedValue({ valid: true, symbol: "USDC", decimals: 6 });
      renderPanel({ jobToken: null });
      const input = await openOtherForm(user);

      await user.type(input, OTHER_TOKEN);
      await user.click(screen.getByTestId("sweep-other-check"));

      expect(await screen.findByTestId("sweep-amount-other")).toHaveTextContent("1.5 USDC");
    });

    it("test 3 — overlapping checks: only the second check's result is shown", async () => {
      const user = userEvent.setup();
      renderPanel({ jobToken: null });
      const input = await openOtherForm(user);

      // Start check for A — keep it pending.
      const deferredA = deferred<{ status: "available"; amount: bigint }>();
      previewSweepExcess.mockReturnValueOnce(deferredA.promise);
      validateTokenContract.mockResolvedValueOnce({ valid: true, symbol: "TKNA", decimals: 6 });

      await user.type(input, OTHER_TOKEN);
      await user.click(screen.getByTestId("sweep-other-check"));

      // Edit to B, start check for B — resolve B immediately.
      await user.clear(input);
      await user.type(input, TOKEN_B);
      previewSweepExcess.mockResolvedValueOnce({ status: "available", amount: BigInt(2_000_000) });
      validateTokenContract.mockResolvedValueOnce({ valid: true, symbol: "TKNB", decimals: 6 });

      await user.click(screen.getByTestId("sweep-other-check"));

      // B resolves; wait for it to settle.
      expect(await screen.findByTestId("sweep-amount-other")).toHaveTextContent("2 TKNB");

      // Now resolve A's stale promise.
      await act(async () => {
        deferredA.resolve({ status: "available", amount: BigInt(9_000_000) });
        await Promise.resolve();
        await Promise.resolve();
      });

      // Must still show B's result, not A's.
      expect(screen.getByTestId("sweep-amount-other")).toHaveTextContent("2 TKNB");
      expect(screen.queryByText("9 TKNA")).not.toBeInTheDocument();
    });

    it("test 4 — stale error: rejecting an old promise must not show an error", async () => {
      const user = userEvent.setup();
      renderPanel({ jobToken: null });
      const input = await openOtherForm(user);

      // Start check for A — keep it pending.
      const deferredA = deferred<never>();
      previewSweepExcess.mockReturnValueOnce(deferredA.promise);

      await user.type(input, OTHER_TOKEN);
      await user.click(screen.getByTestId("sweep-other-check"));

      // Edit input (invalidates A's request).
      await user.clear(input);
      await user.type(input, TOKEN_B);

      // Reject A's stale promise.
      await act(async () => {
        deferredA.reject(new Error("stale RPC error"));
        await Promise.resolve();
        await Promise.resolve();
      });

      // No error must be shown — the stale rejection was discarded.
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  // ── Focus management (#1047) ────────────────────────────────────────────────

  describe("focus management (#1047)", () => {
    // Helper: set up a row in the "available" state so the recover button renders.
    function setupAvailableJob() {
      previewByToken({ [JOB_TOKEN]: { status: "available", amount: BigInt(25_000_000) } });
      return renderPanel();
    }

    it("1 – open: pressing Enter on the recover button moves focus into the confirmation group", async () => {
      const user = userEvent.setup();
      setupAvailableJob();

      // Wait for the recover button to appear, then tab to it and press Enter.
      const recoverBtn = await screen.findByTestId("sweep-button-job");
      recoverBtn.focus();
      await user.keyboard("{Enter}");

      const group = screen.getByTestId("sweep-confirm-job");
      expect(group.contains(document.activeElement)).toBe(true);
    });

    it("2 – cancel: activating Cancel returns focus to the recover button", async () => {
      const user = userEvent.setup();
      setupAvailableJob();

      // Open the confirmation.
      const recoverBtn = await screen.findByTestId("sweep-button-job");
      recoverBtn.focus();
      await user.keyboard("{Enter}");

      // Press Enter on Cancel (focus is now inside the group; Tab to Cancel then Enter).
      const cancelBtn = screen.getByRole("button", { name: "Cancel" });
      cancelBtn.focus();
      await user.keyboard("{Enter}");

      const restoredBtn = screen.getByTestId("sweep-button-job");
      expect(document.activeElement).toBe(restoredBtn);
    });

    it("3 – no focus theft: mounting the component does not move focus into a confirmation", async () => {
      previewByToken({ [JOB_TOKEN]: { status: "available", amount: BigInt(25_000_000) } });
      // Focus something outside the component before rendering.
      const outside = document.createElement("button");
      document.body.appendChild(outside);
      outside.focus();

      renderPanel();

      // After mount (and the initial preview resolves) focus must still be on
      // the external element, not inside any confirmation group.
      await screen.findByTestId("sweep-button-job"); // wait for preview to settle
      expect(document.activeElement).toBe(outside);

      document.body.removeChild(outside);
    });

    it("4 – per-row: cancelling an 'other' confirmation returns focus to the other recover button, not the job one", async () => {
      const user = userEvent.setup();
      previewByToken({
        [JOB_TOKEN]: { status: "available", amount: BigInt(25_000_000) },
        [OTHER_TOKEN]: { status: "available", amount: BigInt(1_500_000) },
      });
      validateTokenContract.mockResolvedValue({ valid: true, symbol: "USDC", decimals: 6 });
      renderPanel();

      // Open the other-token panel and trigger a check.
      await user.click(screen.getByTestId("sweep-other-toggle"));
      const input = screen.getByTestId("sweep-other-input");
      await user.type(input, OTHER_TOKEN);
      await user.click(screen.getByTestId("sweep-other-check"));

      // Open the OTHER confirmation.
      const otherRecoverBtn = await screen.findByTestId("sweep-button-other");
      otherRecoverBtn.focus();
      await user.keyboard("{Enter}");

      // Cancel it.
      const cancelBtn = screen.getByRole("button", { name: "Cancel" });
      cancelBtn.focus();
      await user.keyboard("{Enter}");

      // Focus must return to the OTHER recover button, not the job one.
      expect(document.activeElement).toBe(screen.getByTestId("sweep-button-other"));
      expect(document.activeElement).not.toBe(screen.queryByTestId("sweep-button-job"));
    });
  });

  describe("pending and transaction status", () => {
    it("disables the button and shows progress while a sweep is pending", async () => {
      previewByToken({ [JOB_TOKEN]: { status: "available", amount: BigInt(25_000_000) } });
      renderPanel({
        isSweepPending: (token) => token === JOB_TOKEN,
        getSweepState: () => ({ phase: "signing", error: null, txHash: null }),
      });

      const button = await screen.findByTestId("sweep-button-job");
      expect(button).toBeDisabled();
      expect(button).toHaveTextContent("Recovering…");
      expect(screen.getByText("Sign in wallet...")).toBeInTheDocument();
    });

    it("keeps the panel visible to show success after the surplus is gone", async () => {
      previewByToken({ [JOB_TOKEN]: { status: "nothing" } });
      renderPanel({
        getSweepState: () => ({ phase: "success", error: null, txHash: null }),
      });

      expect(await screen.findByRole("status")).toHaveTextContent("Excess funds recovered.");
      expect(screen.queryByTestId("sweep-button-job")).not.toBeInTheDocument();
    });

    it("shows a failed sweep", async () => {
      previewByToken({ [JOB_TOKEN]: { status: "available", amount: BigInt(25_000_000) } });
      renderPanel({
        getSweepState: () => ({ phase: "error", error: "Transaction rejected.", txHash: null }),
      });

      expect(await screen.findByRole("alert")).toHaveTextContent("Transaction rejected.");
      expect(screen.getByTestId("sweep-button-job")).toBeEnabled();
    });

    it("shows the other token's transaction status", async () => {
      const user = userEvent.setup();
      previewByToken({ [OTHER_TOKEN]: { status: "available", amount: BigInt(1_500_000) } });
      renderPanel({
        jobToken: null,
        getSweepState: (token) =>
          token === OTHER_TOKEN ? { phase: "success", error: null, txHash: null } : idle,
      });

      await user.type(await openOtherForm(user), OTHER_TOKEN);
      await user.click(screen.getByTestId("sweep-other-check"));

      expect(await screen.findByRole("status")).toHaveTextContent("Tokens recovered.");
    });
  });
});
