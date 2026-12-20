// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrKey } from "@stellar/stellar-sdk";
import type { ActionState } from "@/app/hooks/useActionStates";

import buildTxMethodNotAllowed from "@/__tests__/fixtures/backend/build-tx-method-not-allowed.json";
import buildTxSuccess from "@/__tests__/fixtures/backend/build-tx-success.json";
import submitSuccess from "@/__tests__/fixtures/backend/submit-success.json";

import ReplaceArbiterPanel from "@/app/components/ReplaceArbiterPanel";
import RotateFreelancerPanel from "@/app/components/RotateFreelancerPanel";
import WithdrawToPanel from "@/app/components/WithdrawToPanel";
import { submitContractTransaction } from "@/app/lib/transactions";

const idle: ActionState = { phase: "idle", error: null, txHash: null };

const CONTRACT = "CDD5WKK3WT3QVKXMXTJNDIXE4T73FK6GGXDSD6UTJAH6YYZU52SQ4MUH";
const CALLER = "GAODBHVR63Z56MVQRBEJSYM2H5423LJ4WAPUUBOFG4JYY72S6ROKVZRX";
const ARBITER = StrKey.encodeContract(Buffer.alloc(32, 1));
const NEW_ARBITER = StrKey.encodeContract(Buffer.alloc(32, 2));
const NEW_FREELANCER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const RECIPIENT = "GADQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOZPI";

describe("ReplaceArbiterPanel (#1061)", () => {
  it("renders nothing for a non-client viewer", () => {
    const { container } = render(
      <ReplaceArbiterPanel
        currentArbiter={ARBITER}
        isClient={false}
        onReplace={vi.fn()}
        replaceState={idle}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("validates, confirms, then calls onReplace with the new address", async () => {
    const user = userEvent.setup();
    const onReplace = vi.fn();
    render(
      <ReplaceArbiterPanel
        currentArbiter={ARBITER}
        isClient={true}
        onReplace={onReplace}
        replaceState={idle}
      />
    );

    await user.type(screen.getByTestId("replace-arbiter-input"), "not-an-address");
    await user.click(screen.getByTestId("replace-arbiter-start"));
    expect(screen.getByRole("alert")).toHaveTextContent(/invalid/i);
    expect(onReplace).not.toHaveBeenCalled();

    await user.clear(screen.getByTestId("replace-arbiter-input"));
    await user.type(screen.getByTestId("replace-arbiter-input"), NEW_ARBITER);
    await user.click(screen.getByTestId("replace-arbiter-start"));
    await user.click(screen.getByTestId("replace-arbiter-confirm-button"));

    expect(onReplace).toHaveBeenCalledWith(NEW_ARBITER);
  });
});

describe("RotateFreelancerPanel (#1062)", () => {
  it("renders nothing for a non-client viewer", () => {
    const { container } = render(
      <RotateFreelancerPanel
        currentFreelancer={CALLER}
        isClient={false}
        onRotate={vi.fn()}
        rotateState={idle}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("validates, confirms, then calls onRotate with the new address", async () => {
    const user = userEvent.setup();
    const onRotate = vi.fn();
    render(
      <RotateFreelancerPanel
        currentFreelancer={CALLER}
        isClient={true}
        onRotate={onRotate}
        rotateState={idle}
      />
    );

    await user.type(screen.getByTestId("rotate-freelancer-input"), NEW_FREELANCER);
    await user.click(screen.getByTestId("rotate-freelancer-start"));
    await user.click(screen.getByTestId("rotate-freelancer-confirm-button"));

    expect(onRotate).toHaveBeenCalledWith(NEW_FREELANCER);
  });
});

describe("WithdrawToPanel (#1063)", () => {
  it("renders nothing for a non-freelancer viewer", () => {
    const { container } = render(
      <WithdrawToPanel
        isFreelancer={false}
        onWithdraw={vi.fn()}
        onWithdrawTo={vi.fn()}
        withdrawState={idle}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("calls onWithdraw for the plain withdraw path", async () => {
    const user = userEvent.setup();
    const onWithdraw = vi.fn();
    render(
      <WithdrawToPanel
        isFreelancer={true}
        onWithdraw={onWithdraw}
        onWithdrawTo={vi.fn()}
        withdrawState={idle}
      />
    );

    await user.click(screen.getByTestId("withdraw-button"));
    await user.click(screen.getByTestId("withdraw-to-confirm-button"));

    expect(onWithdraw).toHaveBeenCalled();
  });

  it("validates and calls onWithdrawTo with the chosen recipient", async () => {
    const user = userEvent.setup();
    const onWithdrawTo = vi.fn();
    render(
      <WithdrawToPanel
        isFreelancer={true}
        onWithdraw={vi.fn()}
        onWithdrawTo={onWithdrawTo}
        withdrawState={idle}
      />
    );

    await user.click(screen.getByTestId("withdraw-to-toggle"));
    await user.type(screen.getByTestId("withdraw-to-input"), RECIPIENT);
    await user.click(screen.getByTestId("withdraw-to-start"));
    await user.click(screen.getByTestId("withdraw-to-confirm-button"));

    expect(onWithdrawTo).toHaveBeenCalledWith(RECIPIENT);
  });
});

// =============================================================================
// build-tx/submit flow for the three new methods (#1059-style fixture
// coverage): the backend does not allow any of these yet (#1154), so today
// every one of them resolves the "not allowed" fixture; the success fixture
// is exercised too so the happy path is already covered once the allow-list
// lands and nothing here needs to change.
// =============================================================================

vi.mock("@/app/lib/tx_verification", () => ({ verifyPreparedTransaction: vi.fn() }));
vi.mock("@/app/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/config")>()),
  createRpcServer: async () => ({ getTransaction: async () => ({ status: "SUCCESS" }) }),
}));

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe("build-tx/submit for replace_arbiter, rotate_freelancer, withdraw_to", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const methods: Array<{ method: string; args: { type: string; value: unknown }[] }> = [
    {
      method: "replace_arbiter",
      args: [{ type: "address", value: NEW_ARBITER }],
    },
    {
      method: "rotate_freelancer",
      args: [{ type: "address", value: NEW_FREELANCER }],
    },
    {
      method: "withdraw_to",
      args: [
        { type: "address", value: CALLER },
        { type: "address", value: RECIPIENT },
      ],
    },
  ];

  for (const { method, args } of methods) {
    it(`${method}: rejected today with the "method must be one of" validation error`, async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse(buildTxMethodNotAllowed, 400));

      await expect(
        submitContractTransaction({
          contractId: CONTRACT,
          method,
          args,
          sourceAddress: CALLER,
          signTransaction: vi.fn().mockResolvedValue("signed-xdr"),
        })
      ).rejects.toThrow(/method must be one of/i);
    });

    it(`${method}: succeeds once the backend allows it`, async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse(buildTxSuccess))
        .mockResolvedValueOnce(jsonResponse(submitSuccess));

      const txHash = await submitContractTransaction({
        contractId: CONTRACT,
        method,
        args,
        sourceAddress: CALLER,
        signTransaction: vi.fn().mockResolvedValue("signed-xdr"),
      });

      expect(txHash).toBe(submitSuccess.data.hash);
    });
  }
});
