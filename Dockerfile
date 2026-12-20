# escrow-frontend/Dockerfile
#
# Requires output: "export" in next.config.ts.

# Network URLs are shared by the build stage (inlined into the bundle) and the
# serve stage (CSP connect-src templating, #811). Declare them globally so a
# single --build-arg reaches both stages.
ARG NEXT_PUBLIC_SOROBAN_RPC_URL
ARG NEXT_PUBLIC_HORIZON_URL
ARG NEXT_PUBLIC_EXPLORER_URL

# ---- build ----
# Node 24 to match the frontend's existing CI (backend is on 20; the
# mismatch is fine across repos, but pin it here so builds are reproducible).
FROM node:24-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
# --ignore-scripts mirrors the existing CI step. The frontend has no
# native modules needing a postinstall (that's the backend's better-sqlite3).
RUN npm ci --ignore-scripts

COPY . .

# NEXT_PUBLIC_* are inlined into the bundle at build time. They cannot be
# changed by setting env vars on the running container — one image per
# environment, and a contract redeploy means a rebuild, not a restart.
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_BACKEND_URL
ARG NEXT_PUBLIC_CONTRACT_ID
# escrow-factory instance new escrows are created through. Optional: without
# it the create page says escrow creation isn't available yet.
ARG NEXT_PUBLIC_FACTORY_CONTRACT_ID
# No defaults for the network pair: a mainnet build that forgot them would
# otherwise silently ship a testnet-wired bundle.
ARG NEXT_PUBLIC_SOROBAN_RPC_URL
ARG NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE
# Optional: platform arbiter offered as the default on the create form.
# Must be a valid Stellar G… or C… address when set.
ARG NEXT_PUBLIC_DEFAULT_ARBITER
# Optional: WalletConnect mobile-wallet support. Get a project ID at
# https://cloud.reown.com/ and pass it here to enable the WalletConnect
# option in the wallet list.
ARG NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
# Optional: set to "true" to enable client-side error reporting to the
# backend's POST /api/client-errors endpoint.
ARG NEXT_PUBLIC_CLIENT_ERROR_REPORTING
# Optional: testnet token faucet link shown by TestnetOnboardingPanel. Unset
# hides the faucet link rather than breaking anything.
ARG NEXT_PUBLIC_TOKEN_FAUCET_URL

ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_BACKEND_URL=$NEXT_PUBLIC_BACKEND_URL \
    NEXT_PUBLIC_CONTRACT_ID=$NEXT_PUBLIC_CONTRACT_ID \
    NEXT_PUBLIC_FACTORY_CONTRACT_ID=$NEXT_PUBLIC_FACTORY_CONTRACT_ID \
    NEXT_PUBLIC_SOROBAN_RPC_URL=$NEXT_PUBLIC_SOROBAN_RPC_URL \
    NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE=$NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE \
    NEXT_PUBLIC_DEFAULT_ARBITER=$NEXT_PUBLIC_DEFAULT_ARBITER \
    NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=$NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID \
    NEXT_PUBLIC_CLIENT_ERROR_REPORTING=$NEXT_PUBLIC_CLIENT_ERROR_REPORTING \
    NEXT_PUBLIC_TOKEN_FAUCET_URL=$NEXT_PUBLIC_TOKEN_FAUCET_URL

# Reject a plain-HTTP remote backend (mixed content on the HTTPS site).
# Empty is allowed: the app uses same-origin relative /api (nginx proxies it).
# Local http:// loopback URLs are allowed for local docker/dev builds.
RUN case "$NEXT_PUBLIC_BACKEND_URL" in \
      ""|https://*|http://localhost|http://localhost:*|http://localhost/*|http://127.0.0.1|http://127.0.0.1:*|http://127.0.0.1/*|http://\[::1\]|http://\[::1\]:*|http://\[::1\]/*) ;; \
      *) echo "ERROR: NEXT_PUBLIC_BACKEND_URL must start with https:// (got \"$NEXT_PUBLIC_BACKEND_URL\"). Use https://, a localhost URL for local dev, or leave it empty to use same-origin /api." && exit 1 ;; \
    esac
RUN test -n "$NEXT_PUBLIC_CONTRACT_ID" \
      || (echo "ERROR: NEXT_PUBLIC_CONTRACT_ID must be set at build time" && exit 1)
RUN test -n "$NEXT_PUBLIC_SOROBAN_RPC_URL" \
      || (echo "ERROR: NEXT_PUBLIC_SOROBAN_RPC_URL must be set at build time" && exit 1)
RUN test -n "$NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE" \
      || (echo "ERROR: NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE must be set at build time" && exit 1)
# The passphrase must be a known network, and the RPC host must agree with it.
RUN case "$NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE" in \
      "Test SDF Network ; September 2015") \
        echo "$NEXT_PUBLIC_SOROBAN_RPC_URL" | grep -q testnet \
          || (echo "ERROR: testnet passphrase but RPC URL is not a testnet host" && exit 1) ;; \
      "Public Global Stellar Network ; September 2015") \
        ! echo "$NEXT_PUBLIC_SOROBAN_RPC_URL" | grep -q testnet \
          || (echo "ERROR: public passphrase but RPC URL is a testnet host" && exit 1) ;; \
      *) echo "ERROR: unknown NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE" && exit 1 ;; \
    esac
# When set, DEFAULT_ARBITER must be a valid Stellar G… or C… address
# (56 base-32 chars). Rejects typos before they silently disable the feature.
RUN [ -z "$NEXT_PUBLIC_DEFAULT_ARBITER" ] \
      || echo "$NEXT_PUBLIC_DEFAULT_ARBITER" | grep -qE '^[GC][A-Z2-7]{55}$' \
      || (echo "ERROR: NEXT_PUBLIC_DEFAULT_ARBITER is not a valid Stellar G… or C… address (got \"$NEXT_PUBLIC_DEFAULT_ARBITER\")" && exit 1)

RUN npm run build

# With output: "export", next build writes out/. Assert it, so a config
# regression surfaces here instead of as an empty nginx root.
RUN test -d /app/out || (echo "ERROR: out/ missing — is output:'export' set in next.config.ts?" && exit 1)

# ---- serve ----
FROM nginx:1.28-alpine@sha256:a8b39bd9cf0f83869a2162827a0caf6137ddf759d50a171451b335cecc87d236

# Re-declare the global args so they are visible in this stage.
ARG NEXT_PUBLIC_SOROBAN_RPC_URL
ARG NEXT_PUBLIC_HORIZON_URL
ARG NEXT_PUBLIC_EXPLORER_URL
ENV NEXT_PUBLIC_SOROBAN_RPC_URL=$NEXT_PUBLIC_SOROBAN_RPC_URL \
    NEXT_PUBLIC_HORIZON_URL=$NEXT_PUBLIC_HORIZON_URL \
    NEXT_PUBLIC_EXPLORER_URL=$NEXT_PUBLIC_EXPLORER_URL

RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/app.conf
# CSP hash include generated by scripts/gen-csp-hashes.mjs (the `postbuild`
# hook of `npm run build` above), so the hashes always match the out/ shipped
# below. nginx.conf references it as `include /etc/nginx/csp-hashes.conf;`.
COPY --from=build /app/nginx/csp-hashes.conf /etc/nginx/csp-hashes.conf
# Shared security headers (#810) plus CSP connect-src origins (#811). The
# entrypoint regenerates csp-origins.conf at container start from the network
# URLs above; the committed copy is the testnet fallback.
COPY nginx/security_headers.conf /etc/nginx/security_headers.conf
COPY nginx/csp-origins.conf /etc/nginx/csp-origins.conf
COPY nginx/templates/csp-origins.conf.template /etc/nginx/templates/csp-origins.conf.template
COPY scripts/nginx-entrypoint.sh /usr/local/bin/nginx-entrypoint.sh
RUN chmod +x /usr/local/bin/nginx-entrypoint.sh
COPY --from=build /app/out /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/healthz || exit 1

ENTRYPOINT ["/usr/local/bin/nginx-entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
