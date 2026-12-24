# Escrow Frontend

Next.js frontend for the Soroban milestone escrow smart contract on Stellar.

## Live Contract

The contract ID is injected at build time via the `NEXT_PUBLIC_CONTRACT_ID`
environment variable. In CI it comes from the `CONTRACT_ID` repo variable
(see [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) — the
deploy workflow resolves the ID with this priority: manual override → repo
variable → error). The value below is a stale snapshot kept for reference
only; point your browser at the deployed site and copy the ID from the
admin page, or read it from the repo variable.

| Network | Contract ID                                                        |
| ------- | ------------------------------------------------------------------ |
| Testnet | `NEXT_PUBLIC_CONTRACT_ID` (set at build time; see deploy workflow) |

## Tech Stack

- Next.js 15 + TypeScript
- Tailwind CSS
- Stellar SDK
- Freighter Wallet

## Pages

- `/` — Landing page
- `/create` — Create a new escrow job with milestones
- `/dashboard` — View job status and interact with milestones
- `/admin` — Manage whitelisted tokens (admin only). Requires the contract
  admin wallet to be connected; the admin wallet is configured on the
  contract side and is not something you set here.

## Setup

### Run locally against a backend

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the example env file and fill in values:

   ```bash
   cp .env.local.example .env.local
   ```

3. Start the dev server:

   ```bash
   npm run dev
   ```

4. Open http://localhost:3000.

The app defaults to testnet (`NEXT_PUBLIC_SOROBAN_RPC_URL` defaults to
`https://soroban-testnet.stellar.org` and `NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE`
defaults to `Networks.TESTNET`). To run against a local backend, set
`NEXT_PUBLIC_BACKEND_URL=http://localhost:3001` (the backend must serve the
allowlisted read endpoints the frontend calls).

For tests, coverage, the e2e smoke suite, formatting and `knip`, see the [Scripts section in CONTRIBUTING.md](CONTRIBUTING.md#scripts).

### Run in production

The production build is produced by the AWS deploy workflow
(`.github/workflows/deploy.yml`). It inlines the `NEXT_PUBLIC_*` values as
Docker build args, so a contract change requires a rebuild — there is no
runtime override.

## Environment Variables

All `NEXT_PUBLIC_*` variables are read at build time and inlined into the
bundle.

| Variable                                 | Default                               | Purpose                                                                                                                                                                                                                                      |
| ---------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_CONTRACT_ID`                | _(required)_                          | Soroban contract ID the frontend talks to. In CI this comes from the `CONTRACT_ID` repo variable; the deploy workflow allows a manual override via the `contract_id` input.                                                                  |
| `NEXT_PUBLIC_FACTORY_CONTRACT_ID`        | _(empty)_                             | escrow-factory contract the create page calls (`create_escrow`); each escrow it creates is its own contract. In CI this comes from the `FACTORY_CONTRACT_ID` repo variable. Empty: the create page says escrow creation isn't available yet. |
| `NEXT_PUBLIC_BACKEND_URL`                | `http://localhost:3001`               | Base URL of the escrow backend API (used by `app/lib/transactions.ts`).                                                                                                                                                                      |
| `NEXT_PUBLIC_SOROBAN_RPC_URL`            | `https://soroban-testnet.stellar.org` | Soroban RPC endpoint used by `app/lib/config.ts`.                                                                                                                                                                                            |
| `NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE` | `Test SDF Network ; September 2015`   | Network passphrase used by `app/lib/config.ts`; set to `Public Global Stellar Network ; September 2015` for mainnet.                                                                                                                         |
| `NEXT_PUBLIC_DEFAULT_ARBITER`            | _(empty)_                             | Platform arbitration address offered as the recommended arbiter on the create form. Must be a valid Stellar `G…` or `C…` address. In CI set via the `DEFAULT_ARBITER` repo variable. Empty: only the custom arbiter option is shown.         |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`   | _(empty)_                             | Enables WalletConnect mobile-wallet support. Obtain a project ID at [cloud.reown.com](https://cloud.reown.com/). In CI set via the `WALLETCONNECT_PROJECT_ID` repo variable. Empty: WalletConnect is not shown in the wallet list.           |
| `NEXT_PUBLIC_CLIENT_ERROR_REPORTING`     | _(empty)_                             | Set to `"true"` to enable client-side error reporting to the backend's `POST /api/client-errors` endpoint. In CI set via the `CLIENT_ERROR_REPORTING` repo variable. Empty / any other value: reporting is off.                              |
| `NEXT_PUBLIC_TOKEN_FAUCET_URL`           | _(empty)_                             | Testnet token faucet link shown by `TestnetOnboardingPanel`. Empty: the faucet link is hidden.                                                                                                                                               |
| `NEXT_PUBLIC_SITE_URL`                   | `https://milestonepay.app`            | Canonical origin used by `app/lib/site-url.ts` for the sitemap, `robots.txt` and Open Graph metadata. A build-time warning is printed when it is unset (see `scripts/check-site-url.mjs`).                                                   |

## Backend URL (NEXT_PUBLIC_BACKEND_URL)

The site is served over HTTPS. A remote `http://` backend URL is mixed content and is rejected at Docker build time with:

`ERROR: NEXT_PUBLIC_BACKEND_URL must start with https:// (got "<value>"). Use https://, a localhost URL for local dev, or leave it empty to use same-origin /api.`

Accepted values:

- Empty / unset (recommended in production): same-origin relative `/api` paths; nginx proxies `/api`
- `https://...`
- Loopback for local dev: `http://localhost`, `http://127.0.0.1`, `http://[::1]` (optional port and path)

```bash
# Production (recommended): empty - same-origin /api
docker build -t escrow-frontend \
  --build-arg NEXT_PUBLIC_CONTRACT_ID=<your-contract-id> \
  --build-arg NEXT_PUBLIC_FACTORY_CONTRACT_ID=<your-factory-id> \
  --build-arg NEXT_PUBLIC_SOROBAN_RPC_URL=https://soroban-testnet.stellar.org \
  --build-arg "NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE=Test SDF Network ; September 2015" \
  .

# HTTPS backend
docker build -t escrow-frontend \
  --build-arg NEXT_PUBLIC_BACKEND_URL=https://api.example.com \
  --build-arg NEXT_PUBLIC_CONTRACT_ID=<your-contract-id> \
  --build-arg NEXT_PUBLIC_FACTORY_CONTRACT_ID=<your-factory-id> \
  --build-arg NEXT_PUBLIC_SOROBAN_RPC_URL=https://soroban-testnet.stellar.org \
  --build-arg "NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE=Test SDF Network ; September 2015" \
  .

# Local loopback
docker build -t escrow-frontend \
  --build-arg NEXT_PUBLIC_BACKEND_URL=http://localhost:3001 \
  --build-arg NEXT_PUBLIC_CONTRACT_ID=<your-contract-id> \
  --build-arg NEXT_PUBLIC_FACTORY_CONTRACT_ID=<your-factory-id> \
  --build-arg NEXT_PUBLIC_SOROBAN_RPC_URL=https://soroban-testnet.stellar.org \
  --build-arg "NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE=Test SDF Network ; September 2015" \
  .

# Rejected: plain HTTP remote (fails the build)
docker build -t escrow-frontend \
  --build-arg NEXT_PUBLIC_BACKEND_URL=http://example.com \
  --build-arg NEXT_PUBLIC_CONTRACT_ID=<your-contract-id> \
  .
```

## Admin Address Lookup

The admin page identifies the contract admin by calling `get_escrow_state` via
`POST /api/jobs/query` and reading `data.result.admin` from the response.
This requires `escrow-backend` support for the `get_escrow_state` query method
(tracked in `#1164`). Until that backend version is deployed, the admin lookup
returns `null` and the Admin nav link is hidden for all wallets. No frontend
changes are needed when `#1164` lands; the frontend already parses the full
`{ success: true, data: { contractId, method: "get_escrow_state", result: { admin, ... } } }`
response shape.

## Related Repos

- `https://github.com/Goldii-locks/escrow-contract` — Soroban smart contract
