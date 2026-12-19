# Contributing to Milestone Escrow Frontend

Thank you for your interest in contributing! This document outlines the process for making contributions.

## Getting Started

1. Fork the repository on GitHub
2. Clone your forked repo locally
3. Install dependencies: `npm install`
4. Run the development server: `npm run dev`

## Local setup

Use Node.js 24 (`24` in `.nvmrc`; `package.json` `engines.node` is `24.x`) and npm.

Install from the lockfile:

```bash
npm ci
```

Copy the env template and fill in values:

```bash
cp .env.local.example .env.local
```

Variables in `.env.local.example`:

- `NEXT_PUBLIC_CONTRACT_ID` — Soroban contract ID. README lists the testnet ID `CDD5WKK3WT3QVKXMXTJNDIXE4T73FK6GGXDSD6UTJAH6YYZU52SQ4MUH`.
- `NEXT_PUBLIC_BACKEND_URL` — backend origin. The example value is `http://localhost:3001`.
- `NEXT_PUBLIC_SOROBAN_RPC_URL` — Soroban RPC. The example value is `https://soroban-testnet.stellar.org`.
- `NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE` — network passphrase. The example value is `Test SDF Network ; September 2015`.

Start the Next.js app:

```bash
npm run dev
```

To hit a local backend, set `NEXT_PUBLIC_BACKEND_URL` to `http://localhost:3001` (the example value).

The backend lives in [Goldii-locks/escrow-backend](https://github.com/Goldii-locks/escrow-backend); start it locally with `npm install && npm run dev` (it listens on port 3001).

In a production build an empty `NEXT_PUBLIC_BACKEND_URL` means same-origin `/api` (nginx proxies it to the backend). The Docker build rejects a plain `http://` remote URL and allows `https://` and `http://localhost` / `127.0.0.1` / `[::1]`.

For on-chain testnet work, install Freighter and switch it to Stellar testnet (the example passphrase is `Test SDF Network ; September 2015`). Fund the test wallet with Stellar testnet Friendbot, the standard Stellar testnet funding service.

## Making Changes

1. Create a new branch for your feature/fix: `git checkout -b my-feature`
2. Make your changes to the codebase
3. Write tests for new functionality (if applicable)
4. Verify the app runs correctly: `npm run dev`
5. Ensure the code builds: `npm run build`

## Code Style

Follow the project's existing code style and use ESLint to check:

```bash
npm run lint
```

## Project structure

Routes live under `app/` (Next.js App Router), split into two route groups. A
folder in parentheses groups routes under a shared layout without adding a URL
segment, so `app/(app)/create/` serves `/create`.

- `app/(marketing)/` — public pages. Its `layout.tsx` loads only the landing
  fonts and styles, not the wallet stack, so these pages stay light.
  - `/` — `app/(marketing)/page.tsx` (landing)
- `app/(app)/` — the dApp. Its `layout.tsx` wraps pages in `WalletProvider`
  and mounts the wallet overlays and banners.
  - `/create` — `app/(app)/create/`
  - `/dashboard` — `app/(app)/dashboard/`
  - `/admin` — `app/(app)/admin/`
- `app/api/csp-report/` — route handler that receives Content-Security-Policy
  violation reports
- `app/layout.tsx` — root layout shared by both groups; `app/robots.ts` and
  `app/sitemap.ts` generate `/robots.txt` and `/sitemap.xml`

Supporting directories:

- `app/components/` — React UI used by pages and layouts
- `app/lib/` — helpers (config, wallet, backend client)
- `app/hooks/` — React hooks
- `app/context/` — React context (`WalletContext`, `ToastContext`)
- `__tests__/` — every test file (see “Test file convention” below and `vitest.config.mts`)
- `public/` — static assets
- `docs/` — extra notes (not app routes)

### Live vs unreferenced code

Many modules under `app/` are not imported from any page or layout, so changing them does not change what users see. Confirm a module is actually rendered (imported from a route, layout, or a component those routes mount) before extending it. Related: GitHub issue #520.

To list every module under `app/` that no page, layout or route handler
imports, directly or transitively, run:

```bash
npm run reachability
```

Pass `-- --live` to list the reachable modules instead. The script
(`scripts/reachability.mjs`) has no dependencies; it ignores stories and type
declarations.

## Test file convention

**All test files must live in `__tests__/` at the repository root.**

- Correct: `__tests__/my_feature.test.ts`
- Wrong: `app/lib/__tests__/my_feature.test.ts`
- Wrong: `app/components/MyComponent.test.tsx` (co-located)

Use `@/app/...` absolute aliases in imports — relative imports such as
`"../MyComponent"` are not valid from the root `__tests__/` directory:

```ts
// ✓ correct
import { fetchWhitelistedTokens } from "@/app/lib/whitelist";

// ✗ wrong (relative import from a nested location)
import { fetchWhitelistedTokens } from "../whitelist";
```

A check script enforces this convention. Run it before opening a PR:

```bash
npm run check-test-locations
```

This exits with code 1 and lists any misplaced test files if the rule is violated.

## Testing

All tests are in the root `__tests__/` directory. Vitest is configured in `vitest.config.mts` (`environment: "jsdom"`, `setupFiles: ["./vitest.setup.ts"]`).

Run the full suite (`vitest run` via the `test` script). This takes roughly 6.5 minutes:

```bash
npm test
```

Run a single file (forwards the path to `vitest run`; this path exists in the repo):

```bash
npm test -- __tests__/whitelist.test.ts
```

When you add fixtures, match real backend response shapes rather than inventing payload fields.

### Error code source of truth

`app/lib/errors.ts` holds a user-facing message per numeric code for two
on-chain `Error` enums: the escrow contract (`ERROR_MESSAGES`) and the
escrow factory (`FACTORY_ERROR_MESSAGES`). Neither enum's Rust source, nor
generated TS bindings for it, are vendored into this repo (they live in
`escrow-contract`, a separate repository), so there is no automatic way to
read the real enum from here.

The source of truth for "how many codes exist today" is the manually
maintained `MAX_ESCROW_ERROR_CODE` / `MAX_FACTORY_ERROR_CODE` constants at
the top of `app/lib/errors.ts`. `__tests__/error-tables-sync.test.ts` checks
every code from 1 up to each constant has a real, non-placeholder message,
and that no entry exists above it. When the contract adds a new error
variant:

1. Bump the matching `MAX_*_ERROR_CODE` constant.
2. Add the new code's message to the matching table, worded from the
   variant's doc comment in the contract source.

Skipping step 2 fails `error-tables-sync.test.ts`; skipping step 1 means the
new code silently falls back to the generic "(error code N)" message instead
of failing a test, since there is nothing in this repo to detect that the
enum grew. If the contract repo starts publishing a generated JSON of its
error codes (as proposed in issue #1041), this manual bound can be replaced
with a direct comparison against that file.

## Scripts

These `package.json` scripts are not covered above. All of them except `format` also run in CI (`.github/workflows/ci.yml`), so a failure there can be reproduced locally with the same command.

| Script                  | What it does                                                                                                                                                                                                                                                           | Run in CI                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| `npm run test:coverage` | Runs the Vitest suite with V8 coverage (`vitest run --coverage`). Prints a summary and writes `coverage/` (HTML and `coverage-summary.json`). Fails if coverage drops below the thresholds in `vitest.config.mts` (80% statements, functions and lines, 75% branches). | Yes, instead of `npm test` |
| `npm run test:e2e`      | Runs the Playwright smoke tests in `e2e/` against the built static export, in Chromium, Firefox, WebKit and mobile WebKit. Needs the one-time setup below.                                                                                                             | Yes, after `npm run build` |
| `npm run knip`          | Reports unused files, exports and dependencies (`knip --include files,exports,dependencies`). Existing findings are allowlisted in `knip.json` (see `docs/knip-allowlist.md`).                                                                                         | Yes                        |
| `npm run format`        | Rewrites files with Prettier (`ts`, `tsx`, `js`, `mjs`, `mts`, `json`, `css`, `md`).                                                                                                                                                                                   | No                         |
| `npm run format:check`  | Same files as `format`, but only reports unformatted files and exits non-zero. Run `npm run format` to fix them.                                                                                                                                                       | Yes                        |

### Running the e2e smoke tests locally

The smoke tests run against `out/` (the static export) served by nginx in Docker, which mirrors production routing. You need Docker running and port 8080 free.

1. Install the Playwright browsers once (CI installs the same three):

   ```bash
   npx playwright install --with-deps chromium firefox webkit
   ```

   On macOS and Windows, drop `--with-deps`; it installs Linux system packages.

2. Build the static export:

   ```bash
   npm run build
   ```

3. Run the tests:

   ```bash
   npm run test:e2e
   ```

Playwright starts the server for you: its `webServer` runs `e2e/serve.sh`, which writes `e2e/.nginx.generated.conf` from `nginx.conf` (TLS and the redirect server removed) and starts an `nginx` container named `escrow-smoke` on port 8080, serving `out/`. Locally, an already-running server on port 8080 is reused. To run a single browser, add a project, for example `npm run test:e2e -- --project=chromium`. Stop the container afterwards with `docker rm -f escrow-smoke`.

## Pull request checklist

- [ ] `npm run lint` completes with zero warnings
- [ ] `npm run type-check` passes
- [ ] `npm test` passes
- [ ] `npm run check-test-locations` passes
- [ ] If you changed a colour token in `app/globals.css`, you ran `npm run generate-tokens` and committed the updated `app/lib/generated_tokens.ts` (CI regenerates it and fails on any difference)
- [ ] UI changes include screenshots in the PR
- [ ] The PR links the related issue
- [ ] User-facing changes include a line in `CHANGELOG.md`

## Submitting Changes

1. Commit your changes with a clear, descriptive message: `git commit -m "feat: add XYZ functionality"`
2. Push your branch to your fork: `git push origin my-feature`
3. Open a pull request (PR) on the main repository
4. Your PR will be reviewed and merged after approval

## Reporting Issues

If you find a bug or have a feature request, please open an issue on GitHub with clear details:

- Steps to reproduce the problem (if bug)
- Expected behavior
- Actual behavior
- System information (Node version, OS, etc.)

## Code of Conduct

We expect all contributors to be respectful and inclusive in their interactions.

## Changelog

PRs labelled `user-facing` must add one line under `[Unreleased]` in `CHANGELOG.md`, using the Keep a Changelog categories (Added, Changed, Fixed, Removed). Internal changes (refactors, CI, tests, docs-only) do not need an entry.

Each production deploy is then recorded under a dated heading using the titles of `user-facing` PRs.

Example: `- Arbitrator evidence list on the dispute page (#557)`
