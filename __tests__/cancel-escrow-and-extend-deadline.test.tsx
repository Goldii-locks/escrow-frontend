// @vitest-environment jsdom
/**
 * Tests for #1059 (cancel_escrow / revoke_cancel_approval) and #1060
 * (extend_milestone_deadline). Both methods are not yet in the backend's
 * BUILD_TX_ALLOWED_METHODS allow-list (backend #1154), so each method is
 * tested against both response shapes given in the issues: the eventual
 * success shape, and the "not allowed yet" ValidationError the backend
 * returns on main today.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import buildTxSuccess from "@/__tests__/fixtures/backend/build-tx-success.json";
import buildTxMethodNotAllowed from "@/__tests__/fixtures/backend/build-tx-method-not-allowed.json";
import submitSuccess from "@/__tests__/fixtures/backend/submit-success.json";
import { submitContractTransaction } from "@/app/lib/transactions";
import { formatTxError } from "@/app/lib/errors";
import CancelEscrowPanel from "@/app/components/CancelEscrowPanel";
import ExtendMilestoneDeadlinePanel from "@/app/components/ExtendMilestoneDeadlinePanel";
import type { Milestone } from "@/app/lib/api_schemas";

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

function mockBuildTxThenSubmit(buildTxBody: unknown, submitBody: unknown = submitSuccess): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith("/api/jobs/build-tx")
        ? // The backend answers a rejected request with a 4xx, not a 200.
          jsonResponse(
            buildTxBody,
            (buildTxBody as { success?: boolean }).success === false ? 400 : 200
          )
        : jsonResponse(submitBody)
    )
  );
}

const SOURCE_ADDRESS = "GADMIN7XQ7ZQ2ZQ2ZQ2ZQ2ZQ2ZQ2ZQ2ZQ2ZQ2ZQ2ZQ2ZQ2ZQ2ZQ2ZQ2ZQ";

describe("cancel_escrow / revoke_cancel_approval against real backend response shapes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  for (const method of ["cancel_escrow", "revoke_cancel_approval"] as const) {
    it(`${method}: succeeds once the backend allows it`, async () => {
      mockBuildTxThenSubmit(buildTxSuccess);
      const txHash = await submitContractTransaction({
        method,
        args: [{ type: "address", value: SOURCE_ADDRESS }],
        sourceAddress: SOURCE_ADDRESS,
        signTransaction: async () => "SIGNED_XDR_BASE64",
      });
      expect(txHash).toBe(submitSuccess.data.hash);
    });

    it(`${method}: surfaces the backend's "not allowed yet" rejection`, async () => {
      mockBuildTxThenSubmit(buildTxMethodNotAllowed);
      await expect(
        submitContractTransaction({
          method,
          args: [{ type: "address", value: SOURCE_ADDRESS }],
          sourceAddress: SOURCE_ADDRESS,
          signTransaction: async () => "SIGNED_XDR_BASE64",
        })
      ).rejects.toThrow(/method must be one of/);
    });
  }
});

describe("extend_milestone_deadline against real backend response shapes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const args = [
    { type: "address", value: SOURCE_ADDRESS },
    { type: "u32", value: "0" },
    { type: "u32", value: "86400" },
  ];

  it("succeeds once the backend allows it", async () => {
    mockBuildTxThenSubmit(buildTxSuccess);
    const txHash = await submitContractTransaction({
      method: "extend_milestone_deadline",
      args,
      sourceAddress: SOURCE_ADDRESS,
      signTransaction: async () => "SIGNED_XDR_BASE64",
    });
    expect(txHash).toBe(submitSuccess.data.hash);
  });

  it('surfaces the backend\'s "not allowed yet" rejection', async () => {
    mockBuildTxThenSubmit(buildTxMethodNotAllowed);
    const err = await submitContractTransaction({
      method: "extend_milestone_deadline",
      args,
      sourceAddress: SOURCE_ADDRESS,
      signTransaction: async () => "SIGNED_XDR_BASE64",
    }).catch((e) => e);
    expect(formatTxError(err)).toMatch(/method must be one of/);
  });
});

describe("CancelEscrowPanel (#1059)", () => {
  const idleState = { phase: "idle" as const, error: null, txHash: null };

  it("is hidden for a viewer who is neither party", () => {
    const { container } = render(
      <CancelEscrowPanel
        isClient={false}
        isFreelancer={false}
        lockKind="none"
        onCancel={vi.fn()}
        onRevoke={vi.fn()}
        cancelState={idleState}
        revokeState={idleState}
        isCancelPending={false}
        isRevokePending={false}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("is hidden once both parties have already agreed (cancel_locked)", () => {
    const { container } = render(
      <CancelEscrowPanel
        isClient={true}
        isFreelancer={false}
        lockKind="cancel_locked"
        onCancel={vi.fn()}
        onRevoke={vi.fn()}
        cancelState={idleState}
        revokeState={idleState}
        isCancelPending={false}
        isRevokePending={false}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("lets the freelancer confirm and call cancel_escrow", () => {
    const onCancel = vi.fn();
    render(
      <CancelEscrowPanel
        isClient={false}
        isFreelancer={true}
        lockKind="none"
        onCancel={onCancel}
        onRevoke={vi.fn()}
        cancelState={idleState}
        revokeState={idleState}
        isCancelPending={false}
        isRevokePending={false}
      />
    );
    fireEvent.click(screen.getByTestId("cancel-escrow-button"));
    fireEvent.click(screen.getByTestId("cancel-escrow-confirm-button"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("lets the client confirm and call revoke_cancel_approval", () => {
    const onRevoke = vi.fn();
    render(
      <CancelEscrowPanel
        isClient={true}
        isFreelancer={false}
        lockKind="none"
        onCancel={vi.fn()}
        onRevoke={onRevoke}
        cancelState={idleState}
        revokeState={idleState}
        isCancelPending={false}
        isRevokePending={false}
      />
    );
    fireEvent.click(screen.getByTestId("revoke-cancel-button"));
    fireEvent.click(screen.getByTestId("revoke-cancel-confirm-button"));
    expect(onRevoke).toHaveBeenCalledTimes(1);
  });
});

describe("ExtendMilestoneDeadlinePanel (#1060)", () => {
  const idleState = { phase: "idle" as const, error: null, txHash: null };
  const milestones: Milestone[] = [
    { index: 0, amount: "1000", status: "Pending" },
    { index: 1, amount: "2000", status: "Disputed" },
  ];

  it("is hidden for a non-client viewer", () => {
    const { container } = render(
      <ExtendMilestoneDeadlinePanel
        milestones={milestones}
        isClient={false}
        onExtend={vi.fn()}
        getExtendState={() => idleState}
        isExtendPending={() => false}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("only offers extension for extendable milestones, and calls onExtend with the chosen seconds", () => {
    const onExtend = vi.fn();
    render(
      <ExtendMilestoneDeadlinePanel
        milestones={milestones}
        isClient={true}
        onExtend={onExtend}
        getExtendState={() => idleState}
        isExtendPending={() => false}
      />
    );

    expect(screen.getByTestId("extend-deadline-0")).toBeInTheDocument();
    expect(screen.queryByTestId("extend-deadline-1")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("extend-deadline-0-86400"));
    fireEvent.click(screen.getByTestId("extend-deadline-confirm-0-button"));
    expect(onExtend).toHaveBeenCalledWith(0, 86400);
  });
});
