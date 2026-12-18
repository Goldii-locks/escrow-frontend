"use client";
import { clearAllWalletSessionStorage } from "@/app/lib/wallet_session_storage_cleanup";
import {
  createContext,
  useContext,
  useState,
  useCallback,
  ReactNode,
  useEffect,
  useRef,
} from "react";
import { NETWORK_PASSPHRASE } from "@/app/lib/config";
import { NETWORK_PASSPHRASES } from "@/app/lib/network_config";
import { assertWalletNetwork } from "@/app/lib/network";
import { useToast } from "./ToastContext";
import {
  checkSimulationFeeWarning,
  freighterActiveAddress,
  verifyAndRehydrateFreighterAddress,
  type WalletSimulationResult,
  type WalletGasWarningState,
} from "@/app/lib/wallet_session";
import {
  logWalletWarning,
  validateMultiSigAssembly,
  withWalletLoader,
  WalletTransactionTracker,
  signWalletWithTimeout,
  DEFAULT_WALLET_SIGNATURE_TIMEOUT_MS,
  type WalletMultiSigAssemblyOptions,
  type WalletMultiSigAssemblyResult,
  type WalletMultiSigSplit,
  WalletSignatureTimeoutError,
  readTransactionMaxTimeSecs,
} from "@/app/lib/wallet_state_context";
import { walletStateStore } from "@/app/lib/wallet_state_store";
import {
  WalletRejectedError,
  WalletUnavailableError,
  isWalletAvailabilityError,
  isWalletRejectedError,
} from "@/app/lib/errors";
import { submitContractTransaction, type ContractArg } from "@/app/lib/transactions";

/**
 * The kit and its wallet modules are large, so they are downloaded on first
 * use instead of being part of every route's first-load JS (#1140). The
 * promise is cached so concurrent callers share one import.
 */
let kitModulesPromise: Promise<{
  StellarWalletsKit: typeof import("@creit.tech/stellar-wallets-kit").StellarWalletsKit;
  Networks: typeof import("@creit.tech/stellar-wallets-kit").Networks;
  defaultModules: typeof import("@creit.tech/stellar-wallets-kit/modules/utils").defaultModules;
}> | null = null;

function loadKit() {
  if (!kitModulesPromise) {
    kitModulesPromise = Promise.all([
      import("@creit.tech/stellar-wallets-kit"),
      import("@creit.tech/stellar-wallets-kit/modules/utils"),
    ])
      .then(([kit, utils]) => ({
        StellarWalletsKit: kit.StellarWalletsKit,
        Networks: kit.Networks,
        defaultModules: utils.defaultModules,
      }))
      .catch((e) => {
        kitModulesPromise = null;
        throw e;
      });
  }
  return kitModulesPromise;
}

/**
 * Map NETWORK_PASSPHRASE to the kit's Networks enum value.
 * Falls back to Networks.TESTNET for unknown passphrases so the kit
 * never receives an empty string.
 */
function passphraseToKitNetwork(
  passphrase: string,
  Networks: typeof import("@creit.tech/stellar-wallets-kit").Networks
): (typeof Networks)[keyof typeof Networks] {
  switch (passphrase) {
    case NETWORK_PASSPHRASES.PUBLIC:
      return Networks.PUBLIC;
    case NETWORK_PASSPHRASES.FUTURENET:
      return Networks.FUTURENET;
    case NETWORK_PASSPHRASES.TESTNET:
    default:
      return Networks.TESTNET;
  }
}

/**
 * The wallet's active account, read without any user-facing prompt (#595).
 *
 * Only Freighter exposes the active account silently (cached via its watch
 * API). For other wallets `StellarWalletsKit.getAddress()` opens a
 * connect/approval window (Albedo, xBull) or requests access (Freighter when
 * nothing is cached), so callers that run on a timer or before every
 * signature must not use it; they get `undefined` and skip the check.
 */
function readActiveAddressSilently(walletId: string | null): string | undefined {
  if (walletId !== "freighter") return undefined;
  return freighterActiveAddress.getActiveAddress()?.address ?? undefined;
}

export const SUPPORTED_WALLETS = [
  { id: "freighter", label: "Freighter" },
  { id: "albedo", label: "Albedo" },
  { id: "xbull", label: "xBull" },
  { id: "hana", label: "Hana" },
  { id: "lobstr", label: "LOBSTR" },
  { id: "wallet_connect", label: "WalletConnect" },
] as const;

export type SupportedWalletId = (typeof SUPPORTED_WALLETS)[number]["id"];

/**
 * stellar-wallets-kit 2.x renamed its Freighter module to Varial
 * (`productId` "varial"; `FREIGHTER_ID` is an alias of `VARIAL_ID`), so the
 * kit has no module called "freighter" and `setWallet("freighter")` throws.
 * The app keeps "freighter" as its own wallet id; this maps it to the kit's.
 */
const KIT_WALLET_ID_ALIASES: Partial<Record<SupportedWalletId, string>> = { freighter: "varial" };

export function toKitWalletId(walletId: SupportedWalletId): string {
  return KIT_WALLET_ID_ALIASES[walletId] ?? walletId;
}

interface KitSignResult {
  signedTxXdr?: string;
}

interface PendingContractAction {
  /** The job's contract; omitted means the configured `CONTRACT_ID`. */
  contractId?: string;
  method: string;
  args: ContractArg[];
  sourceAddress: string;
}

interface WalletContextType {
  address: string | null;
  assembleMultiSigTransaction: (
    splits: WalletMultiSigSplit[],
    options?: WalletMultiSigAssemblyOptions
  ) => Promise<WalletMultiSigAssemblyResult>;
  /**
   * Open the wallet flow. Pass `walletId` to connect a provider chosen in the
   * same event, before the `selectedWalletId` state update has rendered.
   */
  connect: (walletId?: SupportedWalletId) => Promise<void>;
  disconnect: () => void;
  isConnecting: boolean;
  networkMismatchMessage: string | null;
  selectedWalletId: SupportedWalletId;
  setSelectedWalletId: (walletId: SupportedWalletId) => void;
  signTransaction: (xdr: string) => Promise<string>;
  signatureTimeoutError: WalletSignatureTimeoutError | null;
  signatureTimeoutXdr: string | null;
  clearSignatureTimeout: () => void;
  /** Last contract action submitted, kept so a timed-out signature can be retried with a fresh XDR. */
  lastPendingAction: PendingContractAction | null;
  /** Stage an action so {@link retryLastAction} can rebuild and re-sign it after a timeout. */
  registerPendingAction: (action: PendingContractAction) => void;
  /** Rebuild the last pending transaction (fresh XDR) and request a signature again. */
  retryLastAction: () => Promise<string | null>;
  /** Current simulation result used to derive gas/fee warning state. */
  simulationResult: WalletSimulationResult | null;
  /** Set after a Soroban simulation completes; triggers fee warning evaluation. */
  setSimulationResult: (result: WalletSimulationResult | null) => void;
  /** Derived gas/fee warning state from the latest simulation result. */
  gasWarning: WalletGasWarningState | null;
}

const WalletContext = createContext<WalletContextType | undefined>(undefined);

/** Shared transaction/debug tracker for the active wallet context store. */
const walletTracker = new WalletTransactionTracker();

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  // Start from the static default so prerendered markup and the first client
  // render match; the persisted choice is restored after mount below.
  const [selectedWalletId, setSelectedWalletId] = useState<SupportedWalletId>(
    SUPPORTED_WALLETS[0].id
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      const persisted = walletStateStore.getActiveState();
      if (active && persisted?.selectedWalletId) {
        setSelectedWalletId(persisted.selectedWalletId as SupportedWalletId);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  const [networkMismatchMessage, setNetworkMismatchMessage] = useState<string | null>(null);
  const [signatureTimeoutError, setSignatureTimeoutError] =
    useState<WalletSignatureTimeoutError | null>(null);
  const [signatureTimeoutXdr, setSignatureTimeoutXdr] = useState<string | null>(null);
  /** Last contract action submitted, retained so a timed-out signature can be retried with a fresh XDR. */
  const [lastPendingAction, setLastPendingAction] = useState<PendingContractAction | null>(null);
  const [simulationResult, setSimulationResult] = useState<WalletSimulationResult | null>(null);
  const kitInitRef = useRef<Promise<void> | null>(null);
  const { showToast } = useToast();

  const gasWarning: WalletGasWarningState | null = simulationResult
    ? checkSimulationFeeWarning(simulationResult)
    : null;

  const checkNetwork = useCallback(async (): Promise<string | null> => {
    try {
      const { StellarWalletsKit } = await loadKit();
      const { networkPassphrase: walletPassphrase } = await StellarWalletsKit.getNetwork();

      const walletLabel = SUPPORTED_WALLETS.find((w) => w.id === selectedWalletId)?.label;
      setNetworkMismatchMessage(assertWalletNetwork(walletPassphrase, walletLabel));
      return walletPassphrase;
    } catch (e) {
      logWalletWarning("NETWORK CHECK FAILED", "Failed to check network", {
        err: e,
        phase: "error",
      });
      setNetworkMismatchMessage(null);
      return null;
    }
  }, [selectedWalletId]);

  const ensureKitInitialized = useCallback((): Promise<void> => {
    if (kitInitRef.current) return kitInitRef.current;

    kitInitRef.current = (async () => {
      const { StellarWalletsKit, Networks, defaultModules } = await loadKit();
      const allowedIds = new Set<string>(
        SUPPORTED_WALLETS.map((wallet) => toKitWalletId(wallet.id))
      );

      // WalletConnect pulls in a large SDK, so it is only downloaded when a
      // project ID was set at build time (NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID).
      const walletConnectProjectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";
      const wcModules = [];
      if (walletConnectProjectId) {
        const { WalletConnectModule, WalletConnectTargetChain } =
          await import("@creit.tech/stellar-wallets-kit/modules/wallet-connect");
        // Derive the WalletConnect chain from the build-time passphrase so a
        // mainnet build registers "stellar:pubnet" instead of "stellar:testnet".
        const wcChain =
          NETWORK_PASSPHRASE === NETWORK_PASSPHRASES.PUBLIC
            ? WalletConnectTargetChain.PUBLIC
            : WalletConnectTargetChain.TESTNET;
        wcModules.push(
          new WalletConnectModule({
            projectId: walletConnectProjectId,
            metadata: {
              name: "Goldii Escrow",
              description: "Soroban milestone escrow on Stellar",
              url: window.location.origin,
              icons: [`${window.location.origin}/favicon.ico`],
            },
            allowedChains: [wcChain],
          })
        );
      }

      // LobstrModule is included in defaultModules already; no extra config needed.
      StellarWalletsKit.init({
        modules: [
          ...defaultModules({
            filterBy: (module: { productId: string }) => allowedIds.has(module.productId),
          }),
          ...wcModules,
        ],
        // Derived from the build-time NETWORK_PASSPHRASE so this is never
        // hardcoded to testnet on a mainnet build.
        network: passphraseToKitNetwork(NETWORK_PASSPHRASE, Networks),
        authModal: {
          showInstallLabel: true,
          hideUnsupportedWallets: false,
        },
      });
    })();

    return kitInitRef.current;
  }, []);

  const initialRehydrationDone = useRef(false);

  useEffect(() => {
    if (initialRehydrationDone.current) return;
    initialRehydrationDone.current = true;

    const persisted = walletStateStore.getActiveState();
    if (!persisted) return;

    const walletId = persisted?.selectedWalletId ?? selectedWalletId;

    let active = true;

    const rehydrate = async () => {
      await ensureKitInitialized();
      if (walletId === "freighter") {
        try {
          const verifiedAddress = await verifyAndRehydrateFreighterAddress();
          if (!active) return;
          if (verifiedAddress) {
            setAddress(verifiedAddress);
            await checkNetwork();

            if (!persisted) {
              walletStateStore.setActiveState({
                address: verifiedAddress,
                selectedWalletId: "freighter",
                networkPassphrase: NETWORK_PASSPHRASE,
                connectedAt: Date.now(),
              });
            }

            return;
          }
        } catch (e) {
          logWalletWarning("REHYDRATE FAILED", "Failed to rehydrate freighter active address", {
            err: e,
            phase: "error",
          });
        }

        if (!active) return;
        walletStateStore.clear();
        setAddress(null);
        return;
      }

      loadKit()
        .then(({ StellarWalletsKit }) => StellarWalletsKit.getAddress())
        .then(async (result: { address?: string }) => {
          if (!active) return;
          if (result.address) {
            setAddress(result.address);
            await checkNetwork();

            if (!persisted) {
              walletStateStore.setActiveState({
                address: result.address,
                selectedWalletId: walletId,
                networkPassphrase: NETWORK_PASSPHRASE,
                connectedAt: Date.now(),
              });
            }
          } else {
            walletStateStore.clear();
            setAddress(null);
          }
        })
        .catch(() => {
          if (!active) return;
          walletStateStore.clear();
          setAddress(null);
        });
    };

    rehydrate();

    return () => {
      active = false;
    };
  }, [ensureKitInitialized, checkNetwork, selectedWalletId]);

  /**
   * #595 — Poll for wallet address and network changes while a wallet is
   * connected. This catches mid-session account switches and network switches
   * that the kit does not emit events for.
   *
   * Polling runs every 3 s while the tab is visible. On an address change the
   * context address is updated and per-account state is cleared. On a network
   * change `checkNetwork` re-runs to show or clear the mismatch banner.
   */
  const WALLET_POLL_INTERVAL_MS = 3_000;
  // Keep a ref to the latest address so the poll closure always compares
  // against the current value without adding `address` to the dep array.
  const addressRef = useRef<string | null>(null);
  useEffect(() => {
    addressRef.current = address;
  }, [address]);

  useEffect(() => {
    // Only poll when a wallet is connected.
    if (!address) return;

    let timerId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const poll = async () => {
      if (cancelled) return;
      // Skip while the tab is hidden to avoid unnecessary wakeups.
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        timerId = setTimeout(poll, WALLET_POLL_INTERVAL_MS);
        return;
      }

      try {
        await ensureKitInitialized();

        // ── Address change ──────────────────────────────────────────────────
        const currentAddress = readActiveAddressSilently(selectedWalletId);

        if (cancelled) return;

        if (currentAddress && currentAddress !== addressRef.current) {
          const short = `${currentAddress.slice(0, 4)}…${currentAddress.slice(-4)}`;
          showToast(`Wallet switched to ${short}`, "info");
          setAddress(currentAddress);
          // Clear per-account state so stale job data isn't shown.
          walletStateStore.setActiveState({
            address: currentAddress,
            selectedWalletId,
            networkPassphrase: NETWORK_PASSPHRASE,
            connectedAt: Date.now(),
          });
          // Re-check network for the newly selected account.
          await checkNetwork();
          timerId = setTimeout(poll, WALLET_POLL_INTERVAL_MS);
          return;
        }

        // ── Network change ──────────────────────────────────────────────────
        await checkNetwork();
      } catch {
        // Swallow polling errors — the wallet may be locked/unavailable.
      }

      if (!cancelled) {
        timerId = setTimeout(poll, WALLET_POLL_INTERVAL_MS);
      }
    };

    timerId = setTimeout(poll, WALLET_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [address, selectedWalletId, ensureKitInitialized, checkNetwork, showToast]);

  const connect = useCallback(
    async (requestedWalletId?: SupportedWalletId) => {
      // Guard against being wired straight to onClick, which passes an event.
      const walletId = typeof requestedWalletId === "string" ? requestedWalletId : selectedWalletId;
      setIsConnecting(true);
      walletTracker.track("connect", "connecting", "Opening wallet selector");
      try {
        await withWalletLoader(async () => {
          await ensureKitInitialized();
          const { StellarWalletsKit } = await loadKit();
          StellarWalletsKit.setWallet(toKitWalletId(walletId));

          const result = (await StellarWalletsKit.authModal()) as { address?: string };
          if (result.address) {
            setAddress(result.address);
            walletTracker.track("connect", "success", "Wallet connected");
            const walletNetwork = await checkNetwork();
            walletStateStore.setActiveState({
              address: result.address,
              selectedWalletId: walletId,
              networkPassphrase: NETWORK_PASSPHRASE,
              connectedAt: Date.now(),
            });
            if (walletId === "freighter") {
              freighterActiveAddress.setActiveAddress({
                address: result.address,
                network: walletNetwork ?? "",
                connectedAt: Date.now(),
              });
            }
          }
        });
      } catch (e) {
        walletTracker.track("connect", "error", "Wallet connection failed", e);
        showToast("Failed to connect wallet.", "error");
      } finally {
        setIsConnecting(false);
      }
    },
    [ensureKitInitialized, selectedWalletId, checkNetwork, showToast]
  );

  const disconnect = useCallback(() => {
    void withWalletLoader(async () => {
      try {
        const { StellarWalletsKit } = await loadKit();
        await StellarWalletsKit.disconnect();
      } catch (e) {
        walletTracker.track("disconnect", "error", "Wallet disconnect failed", e);
      }
    });
    walletStateStore.clear();
    freighterActiveAddress.clear();
    clearAllWalletSessionStorage();
    setNetworkMismatchMessage(null);
    setAddress(null);
  }, []);

  const signTransaction = useCallback(
    async (xdr: string): Promise<string> => {
      if (!address) throw new Error("Wallet not connected");
      if (networkMismatchMessage) throw new Error(networkMismatchMessage);
      setSignatureTimeoutError(null);
      setSignatureTimeoutXdr(null);

      return withWalletLoader(async () => {
        try {
          await ensureKitInitialized();
          const { StellarWalletsKit } = await loadKit();
          StellarWalletsKit.setWallet(toKitWalletId(selectedWalletId));

          // #595 — Assert the wallet's current address still matches the
          // address we built the transaction for. If the user switched
          // accounts between building and signing, abort with a clear message
          // rather than broadcasting a transaction signed by the wrong key.
          try {
            const currentAddress = readActiveAddressSilently(selectedWalletId);
            if (currentAddress && currentAddress !== address) {
              const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
              throw new Error(
                `Wallet account changed: transaction was built for ${short(address)} but ` +
                  `your wallet is now on ${short(currentAddress)}. ` +
                  `Please reconnect or switch back to the original account.`
              );
            }
          } catch (assertErr) {
            // Re-throw address-mismatch errors; swallow transient get-address
            // failures so a locked wallet doesn't silently block every sign.
            if (
              assertErr instanceof Error &&
              assertErr.message.startsWith("Wallet account changed:")
            ) {
              throw assertErr;
            }
          }

          // Single timeout source (#628): derive the bound from the
          // transaction's own maxTime when it advertises one, falling back to
          // the default bound. The wallet context owns the timeout, the
          // sensitive-memory cleanup, and the `signatureTimeoutError` alert
          // state — `submitContractTransaction` no longer wraps the call.
          const maxTimeSecs = readTransactionMaxTimeSecs(xdr);
          const timeoutMs =
            maxTimeSecs !== null
              ? Math.min(maxTimeSecs * 1000, DEFAULT_WALLET_SIGNATURE_TIMEOUT_MS)
              : DEFAULT_WALLET_SIGNATURE_TIMEOUT_MS;

          const result = await signWalletWithTimeout(
            { xdr },
            async (transactionXdr) =>
              (await StellarWalletsKit.signTransaction(transactionXdr, {
                address,
                networkPassphrase: NETWORK_PASSPHRASE,
              })) as KitSignResult,
            timeoutMs
          );

          return result.signedTxXdr ?? "";
        } catch (e) {
          const rejected = isWalletRejectedError(e);
          walletTracker.track(
            "sign",
            "error",
            rejected ? "Wallet signTransaction rejected by user" : "Wallet signTransaction failed",
            e
          );

          if (e instanceof WalletSignatureTimeoutError) {
            setSignatureTimeoutError(e);
            setSignatureTimeoutXdr(xdr);
          }

          // A user declining in their wallet is an expected outcome, not a
          // fault: surface it as a warning and normalise it to
          // WalletRejectedError so callers can branch on it. Every other
          // failure is rethrown untouched.
          if (rejected) {
            showToast("Signature cancelled - you rejected the request in your wallet.", "warning");
            throw new WalletRejectedError();
          }

          // Name the wallet the user actually picked, so formatTxError links
          // to its install page rather than Freighter's (#687).
          if (isWalletAvailabilityError(e) && !(e instanceof WalletUnavailableError)) {
            throw new WalletUnavailableError(selectedWalletId);
          }

          throw e;
        }
      });
    },
    [address, networkMismatchMessage, ensureKitInitialized, selectedWalletId, showToast]
  );

  const clearSignatureTimeout = useCallback(() => {
    setSignatureTimeoutError(null);
    setSignatureTimeoutXdr(null);
  }, []);

  /** Stage the last submitted contract action so it can be retried after a signature timeout. */
  const registerPendingAction = useCallback((action: PendingContractAction) => {
    setLastPendingAction(action);
  }, []);

  /**
   * Rebuild the last pending transaction (fresh XDR from the backend) and
   * request a wallet signature again. Called by the global
   * SignatureTimeoutAlert after a signing timeout.
   */
  const retryLastAction = useCallback(async (): Promise<string | null> => {
    const action = lastPendingAction;
    if (!action) return null;
    // Clear the staged action so a stale retry cannot re-submit it twice.
    setLastPendingAction(null);
    try {
      return await submitContractTransaction({
        contractId: action.contractId,
        method: action.method,
        args: action.args,
        sourceAddress: action.sourceAddress,
        signTransaction,
      });
    } catch (err) {
      logWalletWarning("RETRY LAST ACTION FAILED", "Retrying the last contract action failed", {
        err: err instanceof Error ? err : new Error(String(err)),
        phase: "error",
      });
      return null;
    }
  }, [lastPendingAction, signTransaction]);

  const assembleMultiSigTransaction = useCallback(
    async (
      splits: WalletMultiSigSplit[],
      options?: WalletMultiSigAssemblyOptions
    ): Promise<WalletMultiSigAssemblyResult> => {
      return withWalletLoader(async () => {
        try {
          return validateMultiSigAssembly(splits, options);
        } catch (e) {
          walletTracker.track("multisig", "error", "Multi-sig transaction assembly failed", e);
          throw e;
        }
      });
    },
    []
  );

  return (
    <WalletContext.Provider
      value={{
        address,
        assembleMultiSigTransaction,
        connect,
        disconnect,
        isConnecting,
        networkMismatchMessage,
        selectedWalletId,
        setSelectedWalletId,
        signTransaction,
        signatureTimeoutError,
        signatureTimeoutXdr,
        clearSignatureTimeout,
        lastPendingAction,
        registerPendingAction,
        retryLastAction,
        simulationResult,
        setSimulationResult,
        gasWarning,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextType {
  const context = useContext(WalletContext);
  if (context === undefined) {
    throw new Error("useWallet must be used within a WalletProvider");
  }
  return context;
}
