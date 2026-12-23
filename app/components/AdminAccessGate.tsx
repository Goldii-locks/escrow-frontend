import type { ReactNode } from "react";
import type { AdminStatus } from "@/app/hooks/useIsAdmin";
import AdminWhitelistSkeleton from "./AdminWhitelistSkeleton";

export interface AdminAccessGateProps {
  /** Connected wallet address, if any. */
  address: string | null | undefined;
  /** Current result of the contract admin lookup. */
  status: AdminStatus;
  /** Retry a failed admin lookup. */
  onRetry: () => void;
  /** Protected content; never rendered for unauthorized wallets. */
  children: ReactNode;
}

/**
 * Role-check wrapper for the admin whitelist panel. Children render only for
 * a connected admin wallet; every other state shows a prompt, skeleton or
 * an appropriate access-check message.
 */
export default function AdminAccessGate({
  address,
  status,
  onRetry,
  children,
}: AdminAccessGateProps) {
  if (!address) {
    return (
      <p className="text-center text-text-muted">Connect your wallet to manage the whitelist.</p>
    );
  }

  if (status === "loading") {
    return <AdminWhitelistSkeleton label="Verifying admin access" rows={2} />;
  }

  if (status === "error") {
    return (
      <div
        role="alert"
        data-testid="admin-access-error"
        className="border border-amber-800 bg-amber-950/30 rounded-xl p-8 text-center space-y-3"
      >
        <h2 className="text-lg font-semibold text-amber-300">Unable to verify admin access</h2>
        <p className="text-sm text-gray-400">
          The contract admin lookup failed. Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950"
        >
          Retry
        </button>
      </div>
    );
  }

  if (status === "not-admin") {
    return (
      <div
        role="alert"
        data-testid="admin-access-denied"
        className="border border-red-800 bg-red-950/30 rounded-xl p-8 text-center space-y-3"
      >
        <div className="text-4xl" aria-hidden="true">
          🔒
        </div>
        <h2 className="text-lg font-semibold text-red-400">Access Denied</h2>
        <p className="text-sm text-gray-400">
          This page is restricted to the contract admin. Your wallet address does not have admin
          privileges.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
