"use client";

import { useState } from "react";
import { useWallet } from "@/app/context/WalletContext";
import { BACKEND_URL } from "@/app/lib/config";

const EVENT_TYPES = ["delivered", "approved", "disputed", "auto_release_available"];

export default function SettingsPage() {
  const { address } = useWallet();
  const connected = Boolean(address);
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<string[]>([...EVENT_TYPES]);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!connected) {
    return (
      <main className="p-6">
        <h1 className="text-xl font-semibold">Notification settings</h1>
        <p>Please connect your wallet to manage notification settings.</p>
      </main>
    );
  }

  const toggle = (t: string) =>
    setSelected((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch(`${BACKEND_URL}/api/notifications/email/wallet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, email, event_types: selected }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Request failed");
        return;
      }
      setStatus("Confirmation email sent. Confirm and unsubscribe via email.");
    } catch {
      setError("Request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="p-6 max-w-xl">
      <h1 className="text-xl font-semibold">Notification settings</h1>
      <p className="text-sm text-gray-400 mt-1">
        Subscribe one email to all jobs for this wallet. Confirmation and unsubscribe happen by
        email.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="w-full border rounded px-3 py-2"
          placeholder="you@example.com"
        />
        <div className="space-y-2">
          {EVENT_TYPES.map((t) => (
            <label key={t} className="flex items-center gap-2">
              <input type="checkbox" checked={selected.includes(t)} onChange={() => toggle(t)} />
              {t}
            </label>
          ))}
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 rounded bg-indigo-600 text-white"
        >
          {loading ? "Sending…" : "Subscribe"}
        </button>
      </form>
      {status && <p className="mt-3 text-green-400">{status}</p>}
      {error && <p className="mt-3 text-red-400">{error}</p>}
    </main>
  );
}
