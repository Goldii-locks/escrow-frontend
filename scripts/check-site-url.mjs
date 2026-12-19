#!/usr/bin/env node
// Pre-build script: warn when NEXT_PUBLIC_SITE_URL is unset. app/lib/site-url.ts
// falls back to https://milestonepay.app, which is correct for that one
// deployment and wrong for every other one (sitemap, robots.txt and Open
// Graph metadata would all point at the wrong origin).
//
//   node scripts/check-site-url.mjs
//
// Runs automatically before `npm run build` via the prebuild hook — i.e.
// every production build (there is no separate `next dev` invocation of
// this script, since `dev` does not depend on the `build` script).

if (!process.env.NEXT_PUBLIC_SITE_URL) {
  console.warn(
    "WARNING: NEXT_PUBLIC_SITE_URL is not set. Falling back to https://milestonepay.app " +
      "for the sitemap, robots.txt and Open Graph metadata — set it to this deployment's " +
      "real origin before shipping.",
  );
}
