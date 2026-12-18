import { test, expect } from "@playwright/test";
import { Networks, TransactionBuilder, Account, Operation, Asset } from "@stellar/stellar-sdk";
import { mockWallet, TEST_ADDRESS, TEST_KEYPAIR } from "./support/mockWallet";
import { mockApi } from "./support/mockApi";
import { dashboardRoutes, JOB_ID } from "./fixtures/jobs";

// Example for the flow tests: the dashboard loads as the mock wallet and
// shows the job list served from fixtures. Only chromium runs it; the smoke
// suite covers the other browsers.
test.skip(({ browserName }) => browserName !== "chromium", "harness example runs on chromium");

test("dashboard shows the mock wallet as connected and lists its jobs", async ({ page }) => {
  const wallet = await mockWallet(page);
  const api = await mockApi(page, dashboardRoutes());

  await page.goto("/dashboard");

  await expect(page.getByRole("button", { name: "Disconnect" })).toBeVisible();
  await expect(
    page.getByText(`${TEST_ADDRESS.slice(0, 4)}...${TEST_ADDRESS.slice(-4)}`).first()
  ).toBeVisible();
  await expect(page.getByText(`Job #${JOB_ID.slice(0, 8)}`)).toBeVisible();

  expect(api.calls.some((c) => c.path === `/api/jobs/by-wallet/${wallet.address}`)).toBe(true);
  api.assertNoUnexpectedCalls();
});

test("signing returns an envelope signed by the test key", async ({ page }) => {
  const wallet = await mockWallet(page);
  await mockApi(page, dashboardRoutes());
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Disconnect" })).toBeVisible();

  const unsigned = new TransactionBuilder(new Account(TEST_ADDRESS, "1"), {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.payment({ destination: TEST_ADDRESS, asset: Asset.native(), amount: "1" })
    )
    .setTimeout(30)
    .build()
    .toXDR();

  // Drive the same freighter-api message the app's kit sends when signing.
  const signed = await page.evaluate(
    (xdr) =>
      new Promise<string>((resolve) => {
        const messageId = Date.now() + Math.random();
        window.addEventListener("message", (e) => {
          if (
            e.data?.source === "FREIGHTER_EXTERNAL_MSG_RESPONSE" &&
            e.data.messagedId === messageId
          ) {
            resolve(e.data.signedTransaction);
          }
        });
        window.postMessage(
          {
            source: "FREIGHTER_EXTERNAL_MSG_REQUEST",
            messageId,
            type: "SUBMIT_TRANSACTION",
            transactionXdr: xdr,
          },
          window.location.origin
        );
      }),
    unsigned
  );

  const tx = TransactionBuilder.fromXDR(signed, Networks.TESTNET);
  expect(tx.signatures).toHaveLength(1);
  expect(TEST_KEYPAIR.verify(tx.hash(), tx.signatures[0].signature)).toBe(true);
  expect(wallet.signRequests).toEqual([unsigned]);
});

test("mockApi records requests that have no fixture", async ({ page }) => {
  await mockWallet(page);
  const api = await mockApi(page, []);
  await page.goto("/dashboard");
  await expect(page.getByText("Error loading jobs")).toBeVisible();
  expect(api.unexpected.length).toBeGreaterThan(0);
  expect(() => api.assertNoUnexpectedCalls()).toThrow(/unexpected API request/);
});
