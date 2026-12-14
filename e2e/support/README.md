# E2E harness

Flow tests run against the static export (`npm run build`, then `npm run test:e2e`)
with no browser extension, no funded account and no backend.

- `mockWallet(page)` answers the Freighter extension's `postMessage` protocol, so
  the app sees `TEST_ADDRESS` as connected. Transactions the app asks to sign are
  signed in the test process with `TEST_KEYPAIR` (a fixed, unfunded key) and
  recorded in `wallet.signRequests`. Pass `{ connected: false }` to start
  disconnected.
- `mockApi(page, routes)` serves `/api/...` from fixtures and records every call
  in `api.calls`. A request with no matching route gets a 501 and is recorded in
  `api.unexpected`; end each test with `api.assertNoUnexpectedCalls()`. Requests
  that leave the site (RPC, Horizon) get an empty 200.
- `e2e/fixtures/jobs.ts` holds response bodies in the backend's current shapes.
  Override or extend `dashboardRoutes()` per test.

See `e2e/harness.spec.ts` for a worked example. No production code is stubbed.
