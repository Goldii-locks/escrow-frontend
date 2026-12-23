// @vitest-environment jsdom
/**
 * The drop-in embed script (#1122): builds the prefilled /create link for
 * valid attributes, leaves invalid addresses inert, and makes no network
 * requests or cookies. The script is loaded exactly as a browser would —
 * evaluated against the jsdom document — and never loads the create page.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { StrKey } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const FREELANCER = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 7));
const TOKEN = StrKey.encodeContract(Buffer.alloc(32, 1));
const SCRIPT = readFileSync(join(process.cwd(), "public/embed.js"), "utf8");

function runEmbed() {
  // Indirect eval runs it in global scope, like a classic <script>.
  (0, eval)(SCRIPT);
  document.dispatchEvent(new Event("DOMContentLoaded"));
}

describe("public/embed.js (#1122)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    document.body.innerHTML = "";
    document.head.querySelectorAll("style#milesto-embed-styles").forEach((el) => el.remove());
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("turns an anchor with valid attributes into the exact prefilled create link", () => {
    document.body.innerHTML = `<a id="pay" href="#" data-milesto-site="https://milestonepay.app"
      data-milesto-freelancer="${FREELANCER}" data-milesto-token="${TOKEN}"
      data-milesto-amounts="100,250.5" data-milesto-days="7">Pay me</a>`;

    runEmbed();

    const anchor = document.querySelector("a") as HTMLAnchorElement;
    const url = new URL(anchor.href);
    expect(url.origin).toBe("https://milestonepay.app");
    expect(url.pathname).toBe("/create");
    expect(url.searchParams.get("freelancer")).toBe(FREELANCER);
    expect(url.searchParams.get("token")).toBe(TOKEN);
    expect(url.searchParams.get("amounts")).toBe("100,250.5");
    expect(url.searchParams.get("days")).toBe("7");
    expect(anchor.textContent).toBe("Pay me");
    expect(anchor.classList.contains("milesto-pay-button")).toBe(true);
  });

  it("replaces a placeholder element with a styled link using the default label", () => {
    document.body.innerHTML = `<span data-milesto-site="https://milestonepay.app"
      data-milesto-freelancer="${FREELANCER}" data-milesto-amounts="500,500"></span>`;

    runEmbed();

    const anchor = document.querySelector("span, a") as HTMLAnchorElement;
    expect(anchor.tagName).toBe("A");
    expect(new URL(anchor.href).searchParams.get("amounts")).toBe("500,500");
    expect(anchor.textContent).toBe("Pay with Milestone Escrow");
  });

  it("honours data-milesto-text as the button label", () => {
    document.body.innerHTML = `<span data-milesto-text="Hire me"
      data-milesto-freelancer="${FREELANCER}"></span>`;

    runEmbed();

    expect(document.querySelector("a")?.textContent).toBe("Hire me");
  });

  it("makes the button inert with a console warning for an invalid freelancer", () => {
    document.body.innerHTML = `<a href="https://example.com" data-milesto-freelancer="not-an-address">Pay me</a>`;

    runEmbed();

    const anchor = document.querySelector("a") as HTMLAnchorElement;
    expect(anchor.getAttribute("href")).toBeNull();
    expect(anchor.getAttribute("aria-disabled")).toBe("true");
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("[milesto-embed]"),
      expect.anything()
    );
  });

  it("makes the button inert for an invalid token address", () => {
    document.body.innerHTML = `<span data-milesto-freelancer="${FREELANCER}" data-milesto-token="Cshort">Pay</span>`;

    runEmbed();

    expect(document.querySelector("a")).toBeNull();
    expect(document.querySelector("span")?.getAttribute("aria-disabled")).toBe("true");
    expect(console.warn).toHaveBeenCalled();
  });

  it("cuts amounts to 20 entries", () => {
    const amounts = Array.from({ length: 21 }, (_, i) => `${i + 1}`).join(",");
    document.body.innerHTML = `<span data-milesto-freelancer="${FREELANCER}" data-milesto-amounts="${amounts}"></span>`;

    runEmbed();

    const url = new URL((document.querySelector("a") as HTMLAnchorElement).href);
    expect(url.searchParams.get("amounts")?.split(",")).toHaveLength(20);
  });

  it("makes no network requests and sets no cookies", () => {
    document.body.innerHTML = `<span data-milesto-freelancer="${FREELANCER}" data-milesto-amounts="10"></span>`;

    runEmbed();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.cookie).toBe("");
  });
});
