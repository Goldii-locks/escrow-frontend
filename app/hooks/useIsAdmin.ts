"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchAdminAddress } from "@/app/lib/admin";
import { CONTRACT_ID } from "@/app/lib/transactions";

export type AdminStatus = "loading" | "admin" | "not-admin" | "error";

/**
 * Hook to check if the current wallet address is the contract admin.
 * The lookup result is scoped to the current address so a previous wallet's
 * admin status is never exposed while a new address is being checked.
 */
export function useIsAdmin(address: string | null) {
  const [result, setResult] = useState<{ address: string | null; status: AdminStatus }>({
    address: null,
    status: "not-admin",
  });
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!address) {
      setResult({ address: null, status: "not-admin" });
      return;
    }

    const controller = new AbortController();
    setResult({ address, status: "loading" });

    void fetchAdminAddress(CONTRACT_ID, {
      signal: controller.signal,
    }).then((adminAddress) => {
      if (!controller.signal.aborted) {
        setResult({
          address,
          status:
            adminAddress === null
              ? "error"
              : adminAddress === address
                ? "admin"
                : "not-admin",
        });
      }
    });

    return () => controller.abort();
  }, [address, retryCount]);

  const retry = useCallback(() => {
    if (!address) return;
    setResult({ address, status: "loading" });
    setRetryCount((count) => count + 1);
  }, [address]);

  const status = address
    ? result.address === address
      ? result.status
      : "loading"
    : "not-admin";

  return { status, retry };
}
