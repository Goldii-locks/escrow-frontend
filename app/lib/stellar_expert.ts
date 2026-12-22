/**
 * Helpers for building Stellar Expert explorer URLs for job counterparties
 * (client, freelancer, arbiter) on testnet or public mainnet.
 */

export type StellarExplorerNetwork = "testnet" | "public";

const STELLAR_ADDRESS_RE = /^[GC][A-Z2-7]{55}$/;

export function getStellarExpertAccountUrl(
  address: string,
  network: StellarExplorerNetwork = "testnet"
): string | null {
  const trimmed = address.trim();
  if (!STELLAR_ADDRESS_RE.test(trimmed)) {
    return null;
  }
  const pathSegment = trimmed.startsWith("C") ? "contract" : "account";
  return `https://stellar.expert/explorer/${network}/${pathSegment}/${trimmed}`;
}
