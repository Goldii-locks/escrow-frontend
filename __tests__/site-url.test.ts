import { afterEach, describe, expect, it, vi } from "vitest";

describe("parseSiteUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("returns the default when unset", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", undefined as unknown as string);
    delete process.env.NEXT_PUBLIC_SITE_URL;
    const { parseSiteUrl, DEFAULT_SITE_URL } = await import("@/app/lib/site-url");
    expect(parseSiteUrl(undefined).href).toBe(new URL(DEFAULT_SITE_URL).href);
  });

  it("returns the default when empty", async () => {
    const { parseSiteUrl, DEFAULT_SITE_URL } = await import("@/app/lib/site-url");
    expect(parseSiteUrl("").href).toBe(new URL(DEFAULT_SITE_URL).href);
  });

  it("returns the configured URL when valid", async () => {
    const { parseSiteUrl } = await import("@/app/lib/site-url");
    expect(parseSiteUrl("https://milestonepay.example.com").origin).toBe(
      "https://milestonepay.example.com"
    );
  });

  it("throws a message naming NEXT_PUBLIC_SITE_URL for an invalid value", async () => {
    const { parseSiteUrl } = await import("@/app/lib/site-url");
    expect(() => parseSiteUrl("milestone.example.com")).toThrowError(
      /NEXT_PUBLIC_SITE_URL/
    );
  });

  it("does not echo the invalid value in the error message", async () => {
    const { parseSiteUrl } = await import("@/app/lib/site-url");
    try {
      parseSiteUrl("milestone.example.com");
      throw new Error("expected parseSiteUrl to throw");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      expect(message).toContain("NEXT_PUBLIC_SITE_URL");
      expect(message).not.toContain("milestone.example.com");
    }
  });
});
