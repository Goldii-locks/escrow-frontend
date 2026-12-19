import { describe, expect, it } from "vitest";
import { ERROR_MESSAGES, formatTxError, parseContractErrorCode } from "@/app/lib/errors";

const revert = (code: number) => new Error(`Contract execution reverted (error code ${code})`);

describe("contract error codes (#600)", () => {
  it("parses the code from the backend revert message", () => {
    expect(parseContractErrorCode("Contract execution reverted (error code 13)")).toBe(13);
    expect(parseContractErrorCode("something else")).toBeNull();
  });

  it("maps NotFunded, DeadlineNotPassed and Paused to their own messages", () => {
    expect(formatTxError(revert(4))).toMatch(/hasn't been funded yet/);
    expect(formatTxError(revert(11))).toMatch(/deadline has not passed/);
    expect(formatTxError(revert(13))).toMatch(/This escrow is paused/);
  });

  it("falls back to the generic message with the code for unknown codes", () => {
    expect(formatTxError(revert(999))).toBe(
      "The contract rejected this transaction (error code 999). Check the job state and try again."
    );
  });

  it("follows the contract's Error enum numbering", () => {
    // Spot checks against escrow-contract/contracts/milestone-escrow/src/lib.rs.
    expect(ERROR_MESSAGES[1]).toMatch(/already been initialized/); // AlreadyInitialized
    expect(ERROR_MESSAGES[8]).toMatch(/not on the escrow's whitelist/); // TokenNotWhitelisted
    expect(ERROR_MESSAGES[12]).toMatch(/addresses is invalid/); // InvalidAddress
    expect(ERROR_MESSAGES[37]).toMatch(/balance is too low/); // InsufficientBalance
    expect(ERROR_MESSAGES[42]).toMatch(/nothing to recover/); // NothingToSweep (#898)
    expect(Object.keys(ERROR_MESSAGES)).toHaveLength(57);
  });

  it("gives each of the nine formerly generic codes and 56–57 its own message (#1106)", () => {
    expect(ERROR_MESSAGES[38]).toMatch(/dispute timeout is out of range/); // InvalidDisputeTimeout
    expect(ERROR_MESSAGES[44]).toMatch(/different addresses/); // InvalidParties
    expect(ERROR_MESSAGES[47]).toMatch(/auto-release duration is invalid/); // InvalidDuration
    expect(ERROR_MESSAGES[48]).toMatch(/whitelist is already full/); // WhitelistFull
    expect(ERROR_MESSAGES[49]).toMatch(/must stay on the whitelist/); // WhitelistMinimum
    expect(ERROR_MESSAGES[50]).toMatch(/Too many parties/); // TooManyParties
    expect(ERROR_MESSAGES[52]).toMatch(/already been migrated/); // AlreadyMigrated
    expect(ERROR_MESSAGES[53]).toMatch(/signer change is already pending/); // MultiSigConfigPending
    expect(ERROR_MESSAGES[54]).toMatch(/no pending multisig signer change/); // NoPendingMultiSigConfig
    expect(ERROR_MESSAGES[56]).toMatch(/review window.*has closed/); // ReviewWindowClosed
    expect(ERROR_MESSAGES[57]).toMatch(/deadline isn't in the future/); // InvalidDeadline
  });

  it("has a specific message for every code from 1 to 57 (#1106)", () => {
    for (let code = 1; code <= 57; code += 1) {
      expect(ERROR_MESSAGES[code], `missing message for code ${code}`).toBeTypeOf("string");
      expect(ERROR_MESSAGES[code], `generic message for code ${code}`).not.toMatch(/error code/i);
    }
  });
});
