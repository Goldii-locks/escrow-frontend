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
