/**
 * token_info.ts — Token symbol and decimals lookup.
 *
 * Pure functions, no React or network dependencies.
 * Used by WalletActivityPanel to format token amounts with correct symbols/decimals.
 */

export interface TokenInfo {
  symbol: string;
  decimals: number;
  name?: string;
}

// Known tokens on Stellar testnet/mainnet
// These can be extended as needed. The wallet stats endpoint returns
// token contract IDs (C...), and we look them up here.
// If not found, we fall back to shortened contract ID and 7 decimals (XLM default).
const KNOWN_TOKENS: Record<string, TokenInfo> = {
  // Native XLM (not a contract, but used as fallback)
  "native": { symbol: "XLM", decimals: 7, name: "Stellar Lumens" },

  // USDC on Stellar (testnet and mainnet have different contract IDs)
  // Testnet USDC
  "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCNSC": {
    symbol: "USDC",
    decimals: 7,
    name: "USD Coin",
  },
  // Mainnet USDC
  "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2B24GW7TVUIY6LKQQVU2HHGCNSC": {
    symbol: "USDC",
    decimals: 7,
    name: "USD Coin",
  },

  // EURC on Stellar
  "CCERC1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA": {
    symbol: "EURC",
    decimals: 6,
    name: "Euro Coin",
  },

  // yXLM (LumenX)
  "CYXLMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA": {
    symbol: "yXLM",
    decimals: 7,
    name: "LumenX Staked XLM",
  },
};

/**
 * Get token info by contract ID.
 * Returns default (XLM, 7 decimals) if not found.
 */
export function getTokenInfo(contractId: string): TokenInfo {
  return KNOWN_TOKENS[contractId] ?? { symbol: shortContractId(contractId), decimals: 7 };
}

/**
 * Shorten a contract ID for display (first 6 + last 4 chars).
 */
export function shortContractId(contractId: string): string {
  if (contractId.length <= 12) return contractId;
  return `${contractId.slice(0, 6)}…${contractId.slice(-4)}`;
}

/**
 * Format a base-unit amount with the token's symbol and decimals.
 */
export function formatTokenAmount(
  amountStroops: string,
  contractId: string,
  options?: { grouping?: boolean; trimTrailingZeros?: boolean }
): string {
  const { symbol, decimals } = getTokenInfo(contractId);
  const formatted = formatBaseUnits(amountStroops, {
    decimals,
    grouping: options?.grouping ?? true,
    trimTrailingZeros: options?.trimTrailingZeros ?? true,
  });
  return `${formatted} ${symbol}`;
}

// Re-export formatBaseUnits from amounts.ts for internal use
import { formatBaseUnits } from "./amounts";