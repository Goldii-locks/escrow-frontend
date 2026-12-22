export const DEFAULT_SITE_URL = "https://milestonepay.app";

export function parseSiteUrl(raw: string | undefined): URL {
  const value = raw && raw.length > 0 ? raw : DEFAULT_SITE_URL;
  try {
    return new URL(value);
  } catch {
    const shape =
      raw === undefined || raw === "" ? "an empty value" : `a non-URL value (${typeof raw})`;
    throw new Error(
      `NEXT_PUBLIC_SITE_URL must be a valid absolute URL (e.g. "https://example.com"). Received ${shape}.`
    );
  }
}

export const SITE_URL = parseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
