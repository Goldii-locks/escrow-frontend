"use client";

import { useState, useEffect, useCallback } from "react";
import { useWallet } from "@/app/context/WalletContext";
import Navbar from "@/app/components/Navbar";
import AdminAccessGate from "@/app/components/AdminAccessGate";
import AdminWhitelistSkeleton from "@/app/components/AdminWhitelistSkeleton";
import ButtonSpinner from "@/app/components/ButtonSpinner";
import CopyButton from "@/app/components/CopyButton";
import TxStatusBanner from "@/app/components/TxStatusBanner";
import { useActionStates } from "@/app/hooks/useActionStates";
import { useIsAdmin } from "@/app/hooks/useIsAdmin";
import { useToast } from "@/app/context/ToastContext";
import { formatTxError } from "@/app/lib/errors";
import WhitelistConfirmModal from "@/app/components/WhitelistConfirmModal";
import AdminContractHeader from "@/app/components/AdminContractHeader";
import { fetchEscrowFunded, fetchStatsOverview } from "@/app/lib/admin";
import {
  containsCodeTags,
  downloadWhitelistCsv,
  getAddStatusBadge,
  getTokenStatusBadge,
  mapWhitelistResponse,
  sanitizeTokenAddress,
  type StatusBadge,
  type WhitelistAction,
  type WhitelistActionKind,
  type WhitelistEntry,
  whitelistErrorToast,
  whitelistExportEmptyToast,
  whitelistExportSuccessToast,
  whitelistLoadErrorToast,
  whitelistSuccessToast,
} from "@/app/lib/admin_whitelist_panel";
import {
  BACKEND_URL,
  CONTRACT_ID,
  getPhaseLabel,
  runContractAction,
  submitContractTransaction,
} from "@/app/lib/transactions";
import ContractPauseSwitch from "@/app/components/ContractPauseSwitch";
import {
  contractPauseErrorToast,
  contractPauseSuccessToast,
} from "@/app/lib/contract_pause_switch";

export default function AdminPage() {
  const { address, signTransaction } = useWallet();
  const { loading: adminCheckLoading, isAdminUser } = useIsAdmin(address);
  const [tokenAddress, setTokenAddress] = useState("");
  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>([]);
  const [pendingAction, setPendingAction] = useState<WhitelistAction | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  // The contract's whitelist is per escrow and locked once it is funded, so
  // the actions are disabled then. Moving to the factory's add_token /
  // remove_token is tracked in #572.
  const [escrowFunded, setEscrowFunded] = useState<boolean | null>(null);
  const [stats, setStats] = useState<{
    totalJobs: number;
    activeJobs: number;
    completedJobs: number;
    failedJobs: number;
    chart30d: { date: string; count: number }[];
    table: { id: string; createdAt?: string | number; status?: string; amount?: string; token?: string }[];
  } | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const { showToast } = useToast();
  const { getState, isPending, setPhase, setError, setTxHash } = useActionStates();

  const PAUSE_KEY = "toggle-pause";

  const handlePauseToggle = useCallback(
    async (nextPaused: boolean) => {
      if (!address) return;
      let failure: string | null = null;
      const txHash = await runContractAction(
        PAUSE_KEY,
        async (onPhase) => {
          try {
            return await submitContractTransaction({
              // The contract exposes pause and resume as separate admin
              // endpoints, each taking only the admin address.
              method: nextPaused ? "admin_pause_escrow" : "admin_resume_escrow",
              args: [{ type: "address", value: address }],
              sourceAddress: address,
              signTransaction,
              onPhase,
            });
          } catch (err) {
            failure = formatTxError(err);
            throw err;
          }
        },
        { isPending, setPhase, setError, setTxHash }
      );

      if (txHash !== null) {
        const toast = contractPauseSuccessToast(nextPaused);
        showToast(toast.message, toast.type);
      } else if (failure !== null) {
        const toast = contractPauseErrorToast(failure);
        showToast(toast.message, toast.type);
      }
    },
    [address, signTransaction, showToast, isPending, setPhase, setError, setTxHash]
  );

  const fetchWhitelist = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/jobs/whitelisted-tokens?contractId=${CONTRACT_ID}`
      );
      const data = await res.json();
      const entries = mapWhitelistResponse(data);
      if (entries && (res.ok || data?.success)) {
        setWhitelist(entries);
      } else {
        const message = data?.error || "Could not load whitelisted tokens.";
        setListError(message);
        const toast = whitelistLoadErrorToast(message);
        showToast(toast.message, toast.type);
      }
    } catch {
      const message = "Could not connect to backend to load whitelist.";
      setListError(message);
      const toast = whitelistLoadErrorToast(message);
      showToast(toast.message, toast.type);
    } finally {
      setListLoading(false);
    }
  }, [showToast]);

  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const data = await fetchStatsOverview();
      if (data) {
        setStats(data);
      } else {
        setStatsError("Could not load stats overview.");
      }
    } catch {
      setStatsError("Could not connect to backend to load stats.");
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    // Only fetch whitelist if user is admin
    Promise.resolve().then(() => {
      if (active && address && isAdminUser && !adminCheckLoading) {
        void fetchWhitelist();
        void fetchEscrowFunded(CONTRACT_ID).then((funded) => {
          if (active) setEscrowFunded(funded);
        });
        void fetchStats();
      }
    });

    return () => {
      active = false;
    };
  }, [address, isAdminUser, adminCheckLoading, fetchWhitelist, fetchStats]);

  const executeTx = async (
    actionKey: string,
    action: WhitelistActionKind,
    token: string,
    method: string,
    args: { type: string; value: unknown }[]
  ) => {
    if (!address) return;

    let failure: string | null = null;
    const txHash = await runContractAction(
      actionKey,
      async (onPhase) => {
        try {
          return await submitContractTransaction({
            method,
            args,
            sourceAddress: address,
            signTransaction,
            onPhase,
          });
        } catch (err) {
          failure = formatTxError(err);
          throw err;
        }
      },
      { isPending, setPhase, setError, setTxHash }
    );

    if (txHash !== null) {
      const toast = whitelistSuccessToast(action, token);
      showToast(toast.message, toast.type);
      if (action === "add") setTokenAddress("");
      await fetchWhitelist();
    } else if (failure !== null) {
      const toast = whitelistErrorToast(action, token, failure);
      showToast(toast.message, toast.type);
    }
  };

  const handleExport = () => {
    if (whitelist.length === 0) {
      const toast = whitelistExportEmptyToast();
      showToast(toast.message, toast.type);
      return;
    }
    downloadWhitelistCsv(whitelist.map((entry) => entry.address));
    const toast = whitelistExportSuccessToast(whitelist.length);
    showToast(toast.message, toast.type);
  };

  const whitelistLocked = escrowFunded === true;

  // Input containing code tags is ignored; the field keeps its previous value.
  const handleTokenAddressChange = (raw: string) => {
    if (containsCodeTags(raw)) return;
    setTokenAddress(sanitizeTokenAddress(raw));
  };

  // Submitting only opens the confirmation dialog; nothing is signed yet.
  const handleAddToken = (e: React.FormEvent) => {
    e.preventDefault();
    const token = sanitizeTokenAddress(tokenAddress);
    if (!address || !token || whitelistLocked) return;
    setPendingAction({ kind: "add", token });
  };

  const handleRemoveToken = (token: string) => {
    if (!address || whitelistLocked) return;
    setPendingAction({ kind: "remove", token });
  };

  const handleConfirm = async (action: WhitelistAction) => {
    setPendingAction(null);
    if (!address) return;

    await executeTx(
      action.kind === "add" ? "add-token" : `remove-${action.token}`,
      action.kind,
      action.token,
      action.kind === "add" ? "add_whitelisted_token" : "remove_whitelisted_token",
      [
        { type: "address", value: address },
        { type: "address", value: action.token },
      ]
    );
  };

  const addState = getState("add-token");
  const addPending = isPending("add-token");
  const addBadge = getAddStatusBadge(addState.phase);

  return (
    <div className="min-h-screen bg-surface-page text-text-primary">
      <Navbar />
      <main
        id="main-content"
        tabIndex={-1}
        className={`mx-auto px-6 py-12 ${
          address && isAdminUser && !adminCheckLoading ? "max-w-5xl" : "max-w-xl"
        }`}
      >
        <h1 className="text-2xl font-bold mb-2">Token Whitelist Admin</h1>
        <p className="text-sm text-text-muted mb-8">
          Manage whitelisted payment tokens for the escrow contract. Admin wallet required.
        </p>
        <AdminContractHeader />

        <AdminAccessGate address={address} loading={adminCheckLoading} isAdmin={isAdminUser}>
          <div className="space-y-8">
            <ContractPauseSwitch
              disabled={!address}
              isPending={isPending(PAUSE_KEY)}
              onToggle={handlePauseToggle}
            />
            {getState(PAUSE_KEY).phase !== "idle" && (
              <TxStatusBanner
                state={getState(PAUSE_KEY)}
                successMessage="Contract freeze state updated."
              />
            )}
            <p data-testid="escrow-funded-status" className="text-sm text-text-muted">
              Escrow status:{" "}
              {escrowFunded === null ? "Unknown" : escrowFunded ? "Funded" : "Not funded"}
            </p>

            {/* Stats overview (Issue #1114) */}
            <section
              data-testid="admin-stats-overview"
              className="border border-border-strong rounded-xl bg-surface-card p-6 space-y-6"
            >
              <h2 className="text-sm font-semibold text-text-primary">Platform overview</h2>

              {statsLoading ? (
                <AdminWhitelistSkeleton variant="list" />
              ) : statsError ? (
                <p role="alert" className="text-sm text-red-400">{statsError}</p>
              ) : stats ? (
                <>
                  {/* Count cards */}
                  <div
                    data-testid="admin-stats-cards"
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
                  >
                    <StatCard label="Total jobs" value={stats.totalJobs} />
                    <StatCard label="Active jobs" value={stats.activeJobs} />
                    <StatCard label="Completed jobs" value={stats.completedJobs} />
                    <StatCard label="Failed jobs" value={stats.failedJobs} />
                  </div>

                  {/* 30-day bar chart */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-text-primary">Activity (30 days)</h3>
                    <div
                      data-testid="admin-stats-chart"
                      className="flex items-end gap-2 h-32 max-h-[200px]"
                      role="img"
                      aria-label="Job activity over the last 30 days"
                    >
                      {stats.chart30d.map((day) => {
                        const max = Math.max(1, ...stats.chart30d.map((d) => d.count));
                        const height = Math.max(8, Math.round((day.count / max) * 140));
                        return (
                          <div
                            key={day.date}
                            className="flex flex-col items-center gap-1"
                            title={`${day.date}: ${day.count} jobs`}
                          >
                            <div
                              className="w-6 bg-accent rounded-t"
                              style={{ height: `${height}px` }}
                              data-testid="admin-stats-bar"
                            />
                            <span className="text-[10px] text-text-muted leading-none">
                              {day.date.slice(5)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Screen-reader table */}
                  <div className="overflow-x-auto">
                    <table
                      data-testid="admin-stats-table"
                      className="w-full text-sm border-collapse"
                      role="table"
                      aria-label="Recent escrow jobs"
                    >
                      <thead>
                        <tr className="border-b border-border-subtle text-text-muted">
                          <th scope="col" className="text-left p-3">
                            Job ID
                          </th>
                          <th scope="col" className="text-left p-3">Created</th>
                          <th scope="col" className="text-left p-3">Status</th>
                          <th scope="col" className="text-left p-3">Amount</th>
                          <th scope="col" className="text-left p-3">Token</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.table.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-3 text-text-disabled">
                              No recent jobs.
                            </td>
                          </tr>
                        ) : (
                          stats.table.map((row) => (
                            <tr
                              key={row.id}
                              className="border-b border-border-subtle hover:bg-surface-raised"
                            >
                              <td className="p-3 font-mono">{row.id}</td>
                              <td className="p-3">
                                {typeof row.createdAt === "number"
                                  ? new Date(row.createdAt).toLocaleDateString()
                                  : row.createdAt ?? "—"}
                              </td>
                              <td className="p-3">{row.status ?? "—"}</td>
                              <td className="p-3">{row.amount ?? "—"}</td>
                              <td className="p-3">{row.token ?? "—"}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}
            </section>
            {whitelistLocked && (
              <p
                data-testid="whitelist-locked-notice"
                className="text-sm text-amber-300 border border-amber-800 bg-amber-950/40 rounded-lg px-4 py-3"
              >
                This escrow is funded, so its token whitelist can no longer be changed. The
                whitelist is per escrow and only editable before funding; platform-wide token
                management will move to the contract factory.
              </p>
            )}
            <div
              data-testid="whitelist-grid"
              className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start"
            >
              <form
                onSubmit={handleAddToken}
                className="space-y-4 border border-border-strong rounded-xl bg-surface-card p-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-semibold">Add Token</h2>
                  {addBadge && <Badge badge={addBadge} testId="add-status-badge" />}
                </div>
                <div>
                  <label htmlFor="token-address" className="block text-sm text-text-muted mb-1">
                    Token Contract Address
                  </label>
                  <input
                    id="token-address"
                    className="w-full bg-surface-field border border-border-subtle rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                    value={tokenAddress}
                    onChange={(e) => handleTokenAddressChange(e.target.value)}
                    placeholder="C..."
                    required
                    disabled={addPending}
                  />
                </div>
                <button
                  type="submit"
                  disabled={addPending || whitelistLocked || !tokenAddress.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-text-primary font-medium py-3 rounded-lg transition"
                >
                  {addPending && <ButtonSpinner className="h-4 w-4" />}
                  {addPending
                    ? getPhaseLabel(addState.phase) || "Processing..."
                    : "Add to Whitelist"}
                </button>
                <TxStatusBanner
                  state={addState}
                  successMessage="Token added to whitelist successfully."
                />
              </form>

              <section className="border border-border-strong rounded-xl bg-surface-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-semibold">Whitelisted Tokens</h2>
                  <button
                    type="button"
                    onClick={handleExport}
                    disabled={listLoading}
                    className="inline-flex items-center justify-center min-h-[44px] text-xs bg-surface-field hover:bg-surface-raised disabled:opacity-50 border border-border-subtle text-text-primary px-4 py-2.5 rounded-lg transition"
                  >
                    Export CSV
                  </button>
                </div>
                {listLoading ? (
                  <AdminWhitelistSkeleton variant="list" />
                ) : listError ? (
                  <p role="alert" className="text-sm text-red-400">
                    {listError}
                  </p>
                ) : whitelist.length === 0 ? (
                  <p className="text-sm text-text-disabled">No whitelisted tokens found.</p>
                ) : (
                  <ul className="space-y-2">
                    {whitelist.map(({ address: token, symbol, name }) => {
                      const removeKey = `remove-${token}`;
                      const removeState = getState(removeKey);
                      const removePending = isPending(removeKey);

                      return (
                        <li
                          key={token}
                          className="flex flex-col gap-2 bg-surface-field rounded-lg px-4 py-3"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="flex flex-col min-w-0">
                              {(symbol || name) && (
                                <span className="text-sm font-medium truncate">
                                  {symbol || name}
                                </span>
                              )}
                              <span className="flex items-center gap-2 min-w-0">
                                <span className="font-mono text-sm truncate">{token}</span>
                                <CopyButton value={token} label="Token address" />
                              </span>
                            </span>
                            <Badge
                              badge={getTokenStatusBadge(removeState)}
                              testId={`status-badge-${token}`}
                            />
                            <button
                              onClick={() => handleRemoveToken(token)}
                              disabled={removePending || whitelistLocked}
                              className="inline-flex items-center justify-center gap-2 shrink-0 min-h-[44px] text-xs bg-red-800 hover:bg-red-700 disabled:opacity-50 text-text-primary px-4 py-2.5 rounded-lg transition"
                            >
                              {removePending && <ButtonSpinner />}
                              {removePending
                                ? getPhaseLabel(removeState.phase) || "Removing..."
                                : "Remove"}
                            </button>
                          </div>
                          <TxStatusBanner
                            state={removeState}
                            successMessage="Token removed from whitelist successfully."
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </AdminAccessGate>
      </main>
      <WhitelistConfirmModal
        action={pendingAction}
        onCancel={() => setPendingAction(null)}
        onConfirm={handleConfirm}
      />
    </div>
  );
}

function Badge({ badge, testId }: { badge: StatusBadge; testId: string }) {
  return (
    <span data-testid={testId} data-status={badge.status} className={badge.className}>
      <span aria-hidden="true">{badge.icon}</span>
      {badge.label}
    </span>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div
      className="rounded-lg border border-border-subtle bg-surface-field p-4 text-center"
      data-testid="admin-stat-card"
    >
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-semibold text-text-primary">{value}</dd>
    </div>
  );
}
