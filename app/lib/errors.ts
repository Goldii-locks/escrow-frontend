export class WalletRejectedError extends Error {
  constructor() {
    super("You declined the transaction in your wallet.");
    this.name = "WalletRejectedError";
  }
}

export function isWalletRejectedError(err: unknown): boolean {
  if (err instanceof WalletRejectedError) {
    return true;
  }

  if (!(err instanceof Error)) {
    return false;
  }

  const message = err.message.toLowerCase();
  return (
    message.includes("user declined") ||
    message.includes("user rejected") ||
    message.includes("request rejected") ||
    message.includes("denied by the user") ||
    message.includes("cancelled") ||
    message.includes("canceled")
  );
}

export function isWalletAvailabilityError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }

  const message = err.message.toLowerCase();
  return (
    message.includes("freighter not found") ||
    message.includes("wallet not found") ||
    message.includes("wallet extension") ||
    message.includes("extension not installed") ||
    message.includes("no wallet") ||
    message.includes("wallet unavailable")
  );
}

export function formatTxError(err: unknown): string {
  if (isWalletRejectedError(err)) {
    return "You declined the transaction in your wallet.";
  }

  if (err instanceof Error) {
    const message = err.message.toLowerCase();

    if (isWalletAvailabilityError(err)) {
      return "Wallet not available. Install Freighter and connect your wallet.";
    }

    if (message.includes("failed to fetch") || message.includes("network")) {
      return "Network error. Check your connection and try again.";
    }

    if (message.includes("unauthorized")) {
      return "You are not authorized to perform this action.";
    }

    if (message.includes("deadline")) {
      return "The auto-release deadline has not passed yet.";
    }

    if (message.includes("invalid amount") || message.includes("invalid_amount")) {
      return "Invalid release amount. Check the value and try again.";
    }

    if (message.includes("invalid status") || message.includes("invalid_status")) {
      return "This action is not available for the current milestone status.";
    }

    if (message.includes("contract") || message.includes("simulation")) {
      return "The contract rejected this transaction. Check the job state and try again.";
    }

    const txHash = "txHash" in err ? (err as { txHash?: string }).txHash : undefined;
    const baseMessage = err.message || "Something went wrong. Please try again.";
    return txHash ? `${baseMessage} (tx: ${txHash})` : baseMessage;
  }

  return "Something went wrong. Please try again.";
}

// =============================================================================
// Factory and escrow error code tables
// =============================================================================

/**
 * Factory contract error codes. Re-keyed to 1001-1013 so they no longer
 * overlap the escrow contract's own 1-5 error codes.
 */
export const FACTORY_ERROR_MESSAGES: Record<number, string> = {
  1001: "The factory is not initialized.",
  1002: "The factory is already initialized.",
  1003: "You are not authorized to create escrows through this factory.",
  1004: "This token is not accepted by the factory.",
  1005: "Add at least one milestone.",
  1006: "Too many tokens provided.",
  1007: "Arithmetic overflow occurred.",
  1008: "No pending wasm hash to execute.",
  1009: "Invalid wasm hash provided.",
  1010: "Escrow not found.",
  1011: "The escrow is in an invalid state.",
  1012: "The wasm binary was not found.",
  1013: "The factory is paused.",
} as const;

/**
 * Escrow contract error codes (1-5). These sit in a separate range from the
 * factory codes so a single lookup can serve both tables without overlap.
 */
export const ERROR_MESSAGES: Record<number, string> = {
  1: "The escrow is not initialized.",
  2: "The escrow is already initialized.",
  3: "You are not authorized to perform this action.",
  4: "Insufficient funds to complete this action.",
  5: "Invalid amount.",
} as const;

/**
 * Formats a create-escrow contract rejection into a user-facing message.
 * Looks the code up in the factory table first, then the escrow table, then
 * falls back to a generic message.
 */
export function formatCreateEscrowError(code: number): string {
  if (code in FACTORY_ERROR_MESSAGES) {
    return FACTORY_ERROR_MESSAGES[code];
  }

  if (code in ERROR_MESSAGES) {
    return ERROR_MESSAGES[code];
  }

  return `The contract rejected this transaction (error code ${code}).`;
}
