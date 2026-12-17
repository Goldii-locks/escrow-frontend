// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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
