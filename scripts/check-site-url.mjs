#!/usr/bin/env node
// Pre-build script: validate NEXT_PUBLIC_SITE_URL so misconfiguration fails
// with a clear, actionable message instead of an opaque URL parse error deep
// in metadata generation.
//
//   node scripts/check-site-url.mjs
//
// Runs automatically before `npm run build` via the prebuild hook.

const raw = process.env.NEXT_PUBLIC_SITE_URL;

if (!raw) {
  console.warn(
    "WARNING: NEXT_PUBLIC_SITE_URL is not set. Falling back to https://milestonepay.app " +
      "for the sitemap, robots.txt and Open Graph metadata — set it to this deployment's " +
      "real origin before shipping."
  );
} else {
  try {
    new URL(raw);
  } catch {
    console.error(
      `ERROR: NEXT_PUBLIC_SITE_URL must be a valid absolute URL (e.g. "https://example.com"). Received a non-URL value.`
    );
    process.exit(1);
  }
}
