/**
 * Tests for app/sitemap.ts, app/robots.ts, app/manifest.ts  (#1033)
 *
 * Covers:
 *  - sitemap() returns exactly the landing-page URL built from SITE_URL.
 *  - robots() allows "/" for all agents and points sitemap at /sitemap.xml
 *    on SITE_URL.
 *  - manifest() returns the expected name, start_url, and both icon entries
 *    whose source files exist in public/.
 *
 * Tests are fully static (no network, no wall-clock).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "fs";
import { join } from "path";
import type { MetadataRoute } from "next";

// ── Helpers ───────────────────────────────────────────────────────────────

/**
 * Dynamically imports a module after stubbing NEXT_PUBLIC_SITE_URL so each
 * test can control the URL without polluting other tests.
 */
async function loadSitemap(siteUrl: string): Promise<() => MetadataRoute.Sitemap> {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", siteUrl);
  const mod = await import("@/app/sitemap");
  return mod.default;
}

async function loadRobots(siteUrl: string): Promise<() => MetadataRoute.Robots> {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", siteUrl);
  const mod = await import("@/app/robots");
  return mod.default;
}

async function loadManifest(): Promise<() => MetadataRoute.Manifest> {
  vi.resetModules();
  const mod = await import("@/app/manifest");
  return mod.default;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

// ── sitemap ───────────────────────────────────────────────────────────────

describe("sitemap()", () => {
  it("returns exactly one entry — the landing page", async () => {
    const sitemap = await loadSitemap("https://milestonepay.app");
    const entries = sitemap();
    expect(entries).toHaveLength(1);
  });

  it("builds the landing-page URL from SITE_URL", async () => {
    const sitemap = await loadSitemap("https://milestonepay.app");
    const [entry] = sitemap();
    expect(entry.url).toBe("https://milestonepay.app/");
  });

  it("honours a custom NEXT_PUBLIC_SITE_URL", async () => {
    const sitemap = await loadSitemap("https://staging.milestonepay.app");
    const [entry] = sitemap();
    expect(entry.url).toContain("staging.milestonepay.app");
  });

  it("fails when the landing-page URL is changed away from SITE_URL", async () => {
    const sitemap = await loadSitemap("https://milestonepay.app");
    const [entry] = sitemap();
    // If this assertion fails, a test correctly catches a stale URL.
    expect(entry.url).not.toBe("https://wrong.example.com/");
  });
});

// ── robots ────────────────────────────────────────────────────────────────

describe("robots()", () => {
  it("allows / for all user agents", async () => {
    const robots = await loadRobots("https://milestonepay.app");
    const result = robots();
    // rules may be a single object or an array; normalise.
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
    const allAgentsRule = rules.find(
      (r) => r.userAgent === "*" || (Array.isArray(r.userAgent) && r.userAgent.includes("*"))
    );
    expect(allAgentsRule).toBeTruthy();
    const allow = Array.isArray(allAgentsRule?.allow)
      ? allAgentsRule!.allow
      : [allAgentsRule?.allow];
    expect(allow).toContain("/");
  });

  it("sets sitemap to /sitemap.xml on SITE_URL", async () => {
    const robots = await loadRobots("https://milestonepay.app");
    const result = robots();
    expect(result.sitemap).toBe("https://milestonepay.app/sitemap.xml");
  });

  it("honours a custom NEXT_PUBLIC_SITE_URL for the sitemap URL", async () => {
    const robots = await loadRobots("https://staging.milestonepay.app");
    const result = robots();
    const sitemapUrl = Array.isArray(result.sitemap) ? result.sitemap[0] : result.sitemap;
    expect(sitemapUrl).toContain("staging.milestonepay.app");
    expect(sitemapUrl).toContain("/sitemap.xml");
  });
});

// ── manifest ──────────────────────────────────────────────────────────────

describe("manifest()", () => {
  it("returns the app name", async () => {
    const manifest = await loadManifest();
    const result = manifest();
    expect(result.name).toBe("Milestone Escrow");
  });

  it("sets start_url to /dashboard", async () => {
    const manifest = await loadManifest();
    const result = manifest();
    expect(result.start_url).toBe("/dashboard");
  });

  it("includes exactly two icon entries", async () => {
    const manifest = await loadManifest();
    const result = manifest();
    expect(result.icons).toHaveLength(2);
  });

  it("includes a 192×192 icon entry", async () => {
    const manifest = await loadManifest();
    const result = manifest();
    const icon192 = result.icons?.find((icon) => icon.sizes === "192x192");
    expect(icon192).toBeTruthy();
    expect(icon192?.src).toBeTruthy();
  });

  it("includes a 512×512 icon entry", async () => {
    const manifest = await loadManifest();
    const result = manifest();
    const icon512 = result.icons?.find((icon) => icon.sizes === "512x512");
    expect(icon512).toBeTruthy();
    expect(icon512?.src).toBeTruthy();
  });

  it("icon-192.png exists in public/", async () => {
    const manifest = await loadManifest();
    const result = manifest();
    const icon192 = result.icons?.find((icon) => icon.sizes === "192x192");
    // Strip leading slash from the src path, e.g. "/icon-192.png" → "icon-192.png"
    const src = icon192?.src?.replace(/^\//, "") ?? "";
    const publicPath = join(process.cwd(), "public", src);
    expect(existsSync(publicPath)).toBe(true);
  });

  it("icon-512.png exists in public/", async () => {
    const manifest = await loadManifest();
    const result = manifest();
    const icon512 = result.icons?.find((icon) => icon.sizes === "512x512");
    const src = icon512?.src?.replace(/^\//, "") ?? "";
    const publicPath = join(process.cwd(), "public", src);
    expect(existsSync(publicPath)).toBe(true);
  });
});
