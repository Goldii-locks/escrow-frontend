"use client";

import { useCallback, useState } from "react";
import { useWallet } from "@/app/context/WalletContext";
import { BACKEND_URL } from "@/app/lib/transactions";

export interface WalletSession {
  token: string | null;
  loading: boolean;
  error: string | null;
  authenticate: () => Promise<void>;
  clearSession: () => void;
}

/**
 * `useWalletSession` — SEP-10 authentication flow for the escrow frontend.
 *
 * 1. `POST /api/auth/challenge` returns a challenge (a transaction XDR to sign).
 * 2. The connected wallet signs the challenge XDR via `signTransaction`.
 * 3. `POST /api/auth/token` exchanges the signature for a session token.
 *
 * The token is held in memory only (cleared on unmount / `clearSession`) so
 * it never leaks into localStorage or sessionStorage.
 */
export function useWalletSession(): WalletSession {
  const { address, signTransaction } = useWallet();
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const authenticate = useCallback(async () => {
    if (!address) {
      setError("Wallet not connected");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // Step 1: request a challenge from the backend.
      const challengeRes = await fetch(`${BACKEND_URL}/api/auth/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: address }),
      });
      if (!challengeRes.ok) {
        throw new Error(`Challenge request failed (${challengeRes.status})`);
      }
      const challengeBody = await challengeRes.json();
      const challengeXdr = challengeBody?.transaction ?? challengeBody?.challenge;
      if (!challengeXdr) {
        throw new Error("Challenge response missing transaction XDR");
      }

      // Step 2: sign the challenge with the connected wallet.
      const signature = await signTransaction(challengeXdr);
      if (!signature) {
        throw new Error("Wallet did not return a signature");
      }

      // Step 3: exchange the signature for a session token.
      const tokenRes = await fetch(`${BACKEND_URL}/api/auth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account: address,
          transaction: challengeXdr,
          signature,
        }),
      });
      if (!tokenRes.ok) {
        throw new Error(`Token exchange failed (${tokenRes.status})`);
      }
      const tokenBody = await tokenRes.json();
      const sessionToken = tokenBody?.token ?? tokenBody?.session_token;
      if (!sessionToken) {
        throw new Error("Token response missing session token");
      }

      setToken(sessionToken);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Authentication failed";
      setError(message);
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, [address, signTransaction]);

  const clearSession = useCallback(() => {
    setToken(null);
    setError(null);
  }, []);

  return { token, loading, error, authenticate, clearSession };
}
