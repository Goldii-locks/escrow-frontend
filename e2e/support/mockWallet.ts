/**
 * mockWallet.ts — mock Stellar wallet for Playwright E2E flow tests.
 *
 * Intercepts the two on-chain API endpoints the escrow frontend calls:
 *
 *   POST /api/build-tx   →  { success: true, xdr: "<mock-xdr>" }
 *   POST /api/submit     →  { success: true, data: { hash: "<mock-hash>" } }
 *
 * Also routes any unmatched /api/ call to a 400 so stray calls fail loudly
 * instead of silently succeeding.
 *
 * Client-side StrKey validation is mocked (injected via addInitScript) so any
 * well-formed address string passes validation — the tests use placeholder
 * addresses, not real on-chain keys.
 *
 * The wallet connection state is simulated by mocking StellarWalletsKit and
 * seeding localStorage so the WalletContext rehydrates with a connected
 * address.
 *
 * Usage in a spec:
 *   import { mockWallet } from "../support/mockWallet";
 *   await mockWallet(page, { address: "G..." });
 */

import { type Page } from "@playwright/test";

/** Hex-encoded mock XDR (64 bytes) returned by build-tx. */
const MOCK_XDR =
  "AAAAAgAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//wAAAAAAAAAAAAAAAAAAAAAAAAA=";

/** Mock transaction hash returned by submit. */
const MOCK_TX_HASH = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";

let walletPatched = false;

/** Init-script source: mocks StellarWalletsKit, StrKey, and seeds localStorage. */
function initScriptSource(address: string): string {
  return `
    (() => {
      // ── Mock StrKey so placeholder addresses validate ──
      window.StrKey = {
        isValidEd25519PublicKey: () => true,
        isValidContract: () => true,
        isValidEd25519SecretSeed: () => true,
        encodeEd25519PublicKey: () => '${address}',
        encodeContract: () => 'C' + 'A'.repeat(53) + 'T7Q',
        decodeEd25519PublicKey: () => new Uint8Array(32),
        decodeContract: () => new Uint8Array(32),
        encodeEd25519SecretSeed: () => 'S' + 'A'.repeat(54),
        decodeEd25519SecretSeed: () => new Uint8Array(32),
      };

      // ── Mock StellarWalletsKit ──
      window.StellarWalletsKit = {
        init: async () => {},
        getAddress: async () => ({ address: '${address}' }),
        setWallet: async () => {},
        signTransaction: async () => ({ signedTxXdr: 'mock-signed-xdr' }),
        getNetwork: async () => ({ networkPassphrase: 'Testnet SDF Network ; September 2015' }),
        disconnect: async () => {},
        authModal: async () => ({ address: '${address}' }),
      };

      // ── Seed localStorage so WalletContext rehydrates as connected ──
      try {
        localStorage.setItem('milesto_wallet_connected', 'true');
        localStorage.setItem(
          'wallet_state_store_active_state',
          JSON.stringify({
            version: 1,
            address: '${address}',
            selectedWalletId: 'freighter',
            networkPassphrase: 'Testnet SDF Network ; September 2015',
            connectedAt: Date.now(),
          })
        );
      } catch {}
    })();
  `;
}

/**
 * Installs route handlers that mock the wallet build-tx and submit calls,
 * injects a StrKey + StellarWalletsKit mock before the page loads, and seeds
 * localStorage so the wallet appears connected.
 * Safe to call once per test (beforeEach).
 */
export async function mockWallet(
  page: Page,
  options?: { address?: string }
): Promise<void> {
  if (walletPatched) return;
  walletPatched = true;

  const address = options?.address ?? "G" + "A".repeat(53) + "WYW";

  // Inject mocks before any page scripts run.
  await page.addInitScript(initScriptSource(address));

  // Mock build-tx: the frontend posts the contract + args and gets back XDR.
  await page.route("**/api/build-tx", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") {
      await route.fulfill({ status: 405, body: "Method not allowed" });
      return;
    }
    const body = (await request.postDataJSON()) as Record<string, unknown>;
    // Expose the method and args on window for the spec to assert against.
    await page.evaluate(
      ([method, args]) => {
        (window as { __lastBuildTx?: { method: unknown; args: unknown } }).__lastBuildTx = {
          method,
          args,
        };
      },
      [body.method, body.args]
    );
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, xdr: MOCK_XDR }),
    });
  });

  // Mock submit: the frontend posts the signed XDR and gets back a hash.
  await page.route("**/api/submit", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") {
      await route.fulfill({ status: 405, body: "Method not allowed" });
      return;
    }
    const body = (await request.postDataJSON()) as Record<string, unknown>;
    await page.evaluate(
      ([signedTx]) => {
        (window as { __lastSubmit?: { signedTx: unknown } }).__lastSubmit = {
          signedTx,
        };
      },
      [body.signedTransaction ?? body.tx ?? body]
    );
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { hash: MOCK_TX_HASH } }),
    });
  });

  // Mock whitelist API: returns a whitelist containing the test token.
  // The endpoint is /api/jobs/:contractId/whitelist; with empty contractId it's /api/jobs/whitelist.
  await page.route("**/api/jobs/whitelist", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: [
          {
            address: "C" + "A".repeat(53) + "T7Q",
            symbol: "USDC",
            decimals: 7,
          },
        ],
      }),
    });
  });

  // Also match the factory contract ID case if set.
  await page.route("**/api/jobs/*/whitelist", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: [
          {
            address: "C" + "A".repeat(53) + "T7Q",
            symbol: "USDC",
            decimals: 7,
          },
        ],
      }),
    });
  });

  // Mock Soroban RPC (simulateTransaction for token validation).
  // Default RPC URL: https://soroban-testnet.stellar.org
  await page.route("https://soroban-testnet.stellar.org/**", async (route) => {
    const request = route.request();
    const body = (await request.postDataJSON()) as Record<string, unknown>;
    const method = body.method as string;
    if (method === "simulateTransaction") {
      // Return a successful simulation for both symbol() and decimals()
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: {
            ok: true,
            result: { retval: "AAA=" }, // base64 encoded empty result
            cost: "100",
          },
        }),
      });
    } else {
      await route.fulfill({ status: 400, body: "unsupported RPC method" });
    }
  });

  // Any other /api/ call that isn't explicitly mocked → 400 so we don't
  // accidentally rely on a real backend.
  await page.route("**/api/**", async (route) => {
    await route.fulfill({
      status: 400,
      body: JSON.stringify({ success: false, error: "not mocked" }),
    });
  });
}

/** Reads the last build-tx call captured on window.__lastBuildTx. */
export function lastBuildTx(page: Page): { method: unknown; args: unknown } | null {
  return page.evaluate(() => {
    const v = (window as { __lastBuildTx?: { method: unknown; args: unknown } }).__lastBuildTx;
    return v ?? null;
  });
}

/** Reads the last submit call captured on window.__lastSubmit. */
export function lastSubmit(page: Page): { signedTx: unknown } | null {
  return page.evaluate(() => {
    const v = (window as { __lastSubmit?: { signedTx: unknown } }).__lastSubmit;
    return v ?? null;
  });
import type { Page } from "@playwright/test";
import { Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";

/**
 * A fixed, well-known test key. It is derived from a public seed of 32 bytes
 * of 0x01, so it holds no funds on any network and is safe to commit.
 */
export const TEST_KEYPAIR = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1));
export const TEST_ADDRESS = TEST_KEYPAIR.publicKey();

export interface MockWalletOptions {
  /** Network passphrase the mock wallet reports. Defaults to testnet, the build default. */
  networkPassphrase?: string;
  /** Start already connected (persisted session), as after a reload. Default true. */
  connected?: boolean;
}

export interface MockWallet {
  address: string;
  /** XDR of every transaction the app asked the wallet to sign, in order. */
  signRequests: string[];
}

/**
 * Stands in for the Freighter browser extension.
 *
 * `@stellar/freighter-api` (used by the app and by stellar-wallets-kit) talks
 * to the extension through `window.postMessage` with
 * `source: "FREIGHTER_EXTERNAL_MSG_REQUEST"` and waits for a matching
 * `FREIGHTER_EXTERNAL_MSG_RESPONSE`. This script answers those messages, so
 * no production code is changed or stubbed. Signing happens in the test
 * process with {@link TEST_KEYPAIR} and the envelope is returned to the page.
 */
export async function mockWallet(page: Page, options: MockWalletOptions = {}): Promise<MockWallet> {
  const networkPassphrase = options.networkPassphrase ?? Networks.TESTNET;
  const connected = options.connected ?? true;
  const wallet: MockWallet = { address: TEST_ADDRESS, signRequests: [] };

  await page.exposeFunction("__e2eSignTransaction", (xdr: string, passphrase?: string) => {
    wallet.signRequests.push(xdr);
    const tx = TransactionBuilder.fromXDR(xdr, passphrase || networkPassphrase);
    tx.sign(TEST_KEYPAIR);
    return tx.toXDR();
  });

  await page.addInitScript(
    ({ address, networkPassphrase, connected }) => {
      const network = networkPassphrase.includes("Public Global") ? "PUBLIC" : "TESTNET";
      const networkDetails = {
        network,
        networkName: network,
        networkUrl: "",
        networkPassphrase,
        sorobanRpcUrl: "",
      };

      if (connected) {
        const now = Date.now();
        localStorage.setItem(
          "wallet_state_store_active_state",
          JSON.stringify({
            version: 1,
            address,
            selectedWalletId: "freighter",
            networkPassphrase,
            connectedAt: now,
          })
        );
        localStorage.setItem(
          "freighter_connector_active_address",
          JSON.stringify({ version: 1, address, network: networkPassphrase, connectedAt: now })
        );
        // stellar-wallets-kit restores its selected module from these keys.
        localStorage.setItem("@StellarWalletsKit/selectedModuleId", "freighter");
        localStorage.setItem("@StellarWalletsKit/activeAddress", address);
      }
      // freighter-api treats a truthy `window.freighter` as "extension installed".
      (window as unknown as { freighter: boolean }).freighter = true;

      type Req = {
        source?: string;
        messageId?: number;
        type?: string;
        transactionXdr?: string;
        networkPassphrase?: string;
      };
      const signer = window as unknown as {
        __e2eSignTransaction: (xdr: string, passphrase?: string) => Promise<string>;
      };

      async function answer(req: Req): Promise<Record<string, unknown>> {
        switch (req.type) {
          case "REQUEST_CONNECTION_STATUS":
            return { isConnected: true };
          case "REQUEST_ALLOWED_STATUS":
          case "SET_ALLOWED_STATUS":
            return { isAllowed: true };
          case "REQUEST_ACCESS":
          case "REQUEST_PUBLIC_KEY":
            return { publicKey: address };
          case "REQUEST_NETWORK":
          case "REQUEST_NETWORK_DETAILS":
            return { networkDetails, network, networkPassphrase };
          case "SUBMIT_TRANSACTION": {
            const signed = await signer.__e2eSignTransaction(
              req.transactionXdr ?? "",
              req.networkPassphrase
            );
            return { signedTransaction: signed, signerAddress: address };
          }
          default:
            return { apiError: { code: -1, message: `mockWallet: unsupported ${req.type}` } };
        }
      }

      window.addEventListener("message", (event: MessageEvent<Req>) => {
        const req = event.data;
        if (event.source !== window || req?.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST") return;
        void answer(req).then((body) => {
          // freighter-api matches replies on `messagedId` (sic).
          window.postMessage(
            { source: "FREIGHTER_EXTERNAL_MSG_RESPONSE", messagedId: req.messageId, ...body },
            window.location.origin
          );
        });
      });
    },
    { address: TEST_ADDRESS, networkPassphrase, connected }
  );

  return wallet;
}
