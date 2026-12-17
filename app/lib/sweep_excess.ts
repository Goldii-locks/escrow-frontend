/**
 * sweep_excess — helpers for the RecoverExcessFunds panel.
 *
 * previewSweepExcess checks whether a job has an excess token balance that
 * can be swept back to the client. It is called once for the job's own token
 * and once for any additional token the user wants to check.
 */

export type SweepStatus = "idle" | "loading" | "available" | "nothing" | "error";

export interface SweepCheckResult {
  status: SweepStatus;
  /** Human-readable amount when status === "available". */
  amount?: string;
  /** Error message when status === "error". */
  message?: string;
}

/**
 * Checks whether the escrow has excess funds of `tokenAddress` that can be
 * swept to `recipientAddress`. Returns a {@link SweepCheckResult}.
 *
 * On simulation failure the result has status "error" with the error message.
 */
export async function previewSweepExcess(
  contractId: string,
  tokenAddress: string,
  recipientAddress: string
): Promise<SweepCheckResult> {
  try {
    const response = await fetch(
      `/api/sweep-excess?contract=${encodeURIComponent(contractId)}&token=${encodeURIComponent(tokenAddress)}&recipient=${encodeURIComponent(recipientAddress)}`
    );
    if (!response.ok) {
      const text = await response.text().catch(() => "Unknown error");
      console.error("[sweep_excess] preview request failed:", response.status, text);
      return { status: "error", message: `Preview failed: ${text || response.statusText}` };
    }
    const data = (await response.json()) as { amount?: string; nothing?: boolean };
    if (data.nothing) {
      return { status: "nothing" };
    }
    if (data.amount) {
      return { status: "available", amount: data.amount };
    }
    return { status: "nothing" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Simulation failed";
    console.error("[sweep_excess] previewSweepExcess error:", message);
    return { status: "error", message };
  }
}
