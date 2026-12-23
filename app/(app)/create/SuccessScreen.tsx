"use client";

import { useRouter } from "next/navigation";
import Navbar from "@/app/components/Navbar";
import CopyButton from "@/app/components/CopyButton";
import TransactionHash from "@/app/components/TransactionHash";
import { NETWORK_PASSPHRASE } from "@/app/lib/config";
import { networkProseName } from "@/app/lib/network";

/** Shown in place of the form once `create_escrow` has been submitted. */
export default function SuccessScreen({
  txHash,
  escrowContractId,
}: {
  txHash: string;
  escrowContractId?: string | null;
}) {
  const router = useRouter();
  const dashboardHref = escrowContractId
    ? `/dashboard?job=${encodeURIComponent(escrowContractId)}`
    : "/dashboard";
  const networkName = networkProseName(NETWORK_PASSPHRASE);
  // "a custom network" is already a noun phrase; named networks need "Stellar".
  const networkLabel = networkName.startsWith("a ")
    ? "a custom Stellar network"
    : `Stellar ${networkName}`;

  return (
    <div className="min-h-screen bg-surface-page text-text-primary flex flex-col">
      <Navbar />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 overflow-y-auto flex items-center justify-center"
      >
        <div className="text-center px-4 py-12 animate-fade-in">
          <div className="text-success-soft text-5xl mb-4" aria-hidden="true">
            ✓
          </div>
          <h2 className="text-xl font-bold mb-2">Job Created!</h2>
          <p className="text-text-muted text-sm mb-6" data-testid="success-network-copy">
            Your escrow job is live on {networkLabel}.
          </p>
          {escrowContractId && (
            <div className="mb-4 max-w-md mx-auto">
              <p className="text-xs text-text-muted mb-1">Escrow address</p>
              <div className="flex items-center justify-center gap-2">
                <span
                  className="font-mono text-xs text-text-muted truncate"
                  title={escrowContractId}
                  data-testid="escrow-contract-id"
                >
                  {escrowContractId}
                </span>
                <CopyButton value={escrowContractId} label="Escrow address" />
              </div>
            </div>
          )}
          <TransactionHash
            txHash={txHash}
            passphrase={NETWORK_PASSPHRASE}
            linkLabel="View transaction on Stellar Expert →"
            className="justify-center mb-4 max-w-md mx-auto text-text-muted"
          />
          <div className="mt-6">
            <button
              onClick={() => router.push(dashboardHref)}
              className="bg-accent hover:bg-accent-hover active:scale-95 text-text-primary text-sm font-medium px-6 py-2 rounded-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page"
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
