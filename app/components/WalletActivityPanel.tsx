"use client";

import { useEffect, useState } from "react";
import { BACKEND_URL } from "@/app/lib/transactions";
import { formatTokenAmount, shortContractId } from "@/app/lib/token_info";

interface WalletStatsData {
  address: string;
  escrowed: Record<string, string>;
  released: Record<string, string>;
  paidOut: Record<string, string>;
  refunded: Record<string, string>;
}

interface WalletStatsResponse {
  success: boolean;
  data: WalletStatsData;
  error?: string;
}

interface TokenRow {
  contractId: string;
  symbol: string;
  escrowed: string;
  released: string;
  paidOut: string;
  refunded: string;
}

export function WalletActivityPanel({ address }: { address: string }) {
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    let active = true;

    const fetchStats = async () => {
      if (!address) {
        setLoading(false);
        return;
      }

      try {
        const res = await fetch(
          `${BACKEND_URL}/api/wallets/${encodeURIComponent(address)}/stats`
        );

        if (!active) return;

        if (res.status === 404) {
          // Route not deployed yet — fail silently
          setLoading(false);
          return;
        }

        if (!res.ok) {
          setError(`Failed to load wallet stats (${res.status})`);
          setLoading(false);
          return;
        }

        const json = await res.json();

        if (!active) return;

        if (json.success === false) {
          setError(json.error || "Failed to load wallet stats");
          setLoading(false);
          return;
        }

        const data: WalletStatsData = json.data;

        // Collect all unique token contract IDs across all categories
        const allContractIds = new Set<string>([
          ...Object.keys(data.escrowed),
          ...Object.keys(data.released),
          ...Object.keys(data.paidOut),
          ...Object.keys(data.refunded),
        ]);

        // Build token rows
        const rows: TokenRow[] = Array.from(allContractIds).map((contractId) => ({
          contractId,
          symbol: shortContractId(contractId),
          escrowed: data.escrowed[contractId] ?? "0",
          released: data.released[contractId] ?? "0",
          paidOut: data.paidOut[contractId] ?? "0",
          refunded: data.refunded[contractId] ?? "0",
        }));

        setTokens(rows);
        setLoading(false);
      } catch (err) {
        if (!active) return;
        // Network error — fail silently
        setLoading(false);
      }
    };

    fetchStats();

    return () => {
      active = false;
    };
  }, [address]);

  if (loading) {
    return (
      <div
        data-testid="wallet-activity-panel"
        className="mb-4 p-4 bg-surface-card border border-border-subtle rounded-lg animate-pulse"
      >
        <div className="flex items-center gap-2 mb-3">
          <div className="w-6 h-6 bg-surface-field rounded" />
          <div className="w-24 h-5 bg-surface-field rounded" />
        </div>
        <div className="space-y-2">
          <div className="h-4 bg-surface-field rounded w-1/2" />
          <div className="h-4 bg-surface-field rounded w-1/3" />
          <div className="h-4 bg-surface-field rounded w-1/3" />
          <div className="h-4 bg-surface-field rounded w-1/4" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        data-testid="wallet-activity-panel"
        className="mb-4 p-4 bg-surface-card border border-border-subtle rounded-lg"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-surface-field rounded" />
            <h3 className="text-sm font-semibold text-text-primary">Your Activity</h3>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="text-xs px-3 py-1.5 bg-accent hover:bg-accent-hover text-surface-page rounded-lg font-medium transition"
          >
            Retry
          </button>
        </div>
        <p className="text-sm text-text-muted mt-2">{error}</p>
      </div>
    );
  }

  if (tokens.length === 0) {
    return (
      <div
        data-testid="wallet-activity-panel"
        className="mb-4 p-4 bg-surface-card border border-border-subtle rounded-lg"
      >
        <div className="flex items-center gap-2 mb-2">
          <div className="w-6 h-6 bg-surface-field rounded" />
          <h3 className="text-sm font-semibold text-text-primary">Your Activity</h3>
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="ml-auto text-xs text-accent-soft hover:text-accent-soft-hover underline-offset-2 hover:underline"
            aria-expanded={isOpen}
            aria-controls="wallet-activity-content"
          >
            {isOpen ? "Hide" : "Show"}
          </button>
        </div>
        <div id="wallet-activity-content" hidden={!isOpen}>
          <p className="text-sm text-text-muted">No activity yet</p>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="wallet-activity-panel" className="mb-4">
      <details className="bg-surface-card border border-border-subtle rounded-lg">
        <summary
          className="flex items-center justify-between p-4 cursor-pointer list-none"
          onClick={(e) => {
            e.preventDefault();
            setIsOpen(!isOpen);
          }}
          aria-expanded={isOpen}
        >
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-surface-field rounded" />
            <h3 className="text-sm font-semibold text-text-primary">Your Activity</h3>
          </div>
          <span className="text-xs text-text-muted">
            {isOpen ? "▲" : "▼"}
          </span>
        </summary>
        <div className="px-4 pb-4" hidden={!isOpen}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" role="table">
              <thead>
                <tr className="text-left text-text-muted border-b border-border-subtle">
                  <th className="pb-2 pr-4 font-medium">Token</th>
                  <th className="pb-2 pr-4 font-medium text-right">Escrowed</th>
                  <th className="pb-2 pr-4 font-medium text-right">Released</th>
                  <th className="pb-2 pr-4 font-medium text-right">Paid Out</th>
                  <th className="pb-2 pr-4 font-medium text-right">Refunded</th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((token) => (
                  <tr
                    key={token.contractId}
                    className="border-b border-border-subtle/50 last:border-b-0"
                  >
                    <td className="py-2 pr-4 font-mono text-xs">
                      <span className="text-text-primary">{token.symbol}</span>
                      {token.symbol.startsWith("C") && token.symbol.includes("…") && (
                        <span className="ml-1 text-text-disabled">
                          ({token.contractId.slice(0, 8)}…{token.contractId.slice(-4)})
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono text-text-secondary">
                      {formatTokenAmount(token.escrowed, token.contractId)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono text-text-secondary">
                      {formatTokenAmount(token.released, token.contractId)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono text-text-secondary">
                      {formatTokenAmount(token.paidOut, token.contractId)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono text-text-secondary">
                      {formatTokenAmount(token.refunded, token.contractId)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </div>
  );
}