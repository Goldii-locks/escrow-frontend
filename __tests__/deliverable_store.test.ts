// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  base64ToBytes,
  buildDeliverableContent,
  hashDeliverableContent,
  sha256BytesHex,
  sha256Hex,
  storeDeliverable,
} from "@/app/lib/deliverable_store";

describe("buildDeliverableContent", () => {
  it("builds canonical JSON with fixed key order", () => {
    expect(
      buildDeliverableContent({
        link: "https://example.com",
        note: "done",
        fileName: "proof.png",
      })
    ).toBe('{"fileName":"proof.png","link":"https://example.com","note":"done"}');
  });

  it("omits absent fields", () => {
    expect(buildDeliverableContent({ link: "https://example.com" })).toBe(
      '{"link":"https://example.com"}'
    );
    expect(buildDeliverableContent({ note: "n" })).toBe('{"note":"n"}');
    expect(buildDeliverableContent({ fileName: "f.txt" })).toBe('{"fileName":"f.txt"}');
  });

  it("returns empty canonical object when all fields are empty/absent", () => {
    expect(buildDeliverableContent({})).toBe("{}");
    expect(buildDeliverableContent({ link: "", note: null, fileName: undefined })).toBe("{}");
  });

  it("does not collide when a note contains delimiter-like content", () => {
    const noteWithInjectedFile = buildDeliverableContent({
      note: "x\nfile:report.pdf",
    });
    const actualFile = buildDeliverableContent({
      note: "x",
      fileName: "report.pdf",
    });
    expect(noteWithInjectedFile).not.toBe(actualFile);
  });

  it("includes file bytes digest when provided", () => {
    expect(
      buildDeliverableContent({
        fileName: "same.txt",
        fileSha256: "aaa",
      })
    ).toBe('{"fileName":"same.txt","fileSha256":"aaa"}');
  });
});

describe("hashDeliverableContent", () => {
  it("hashes UTF-8 text to expected digest", async () => {
    const result = await hashDeliverableContent("test");
    expect(result).toBe(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
    );
  });

  it("hashes the colliding pair to different digests", async () => {
    const a = buildDeliverableContent({ note: "x\nfile:report.pdf" });
    const b = buildDeliverableContent({ note: "x", fileName: "report.pdf" });
    await expect(hashDeliverableContent(a)).resolves.not.toBe(
      await hashDeliverableContent(b)
    );
  });

  it("hashes same filename with different bytes to different digests", async () => {
    const a = buildDeliverableContent({
      fileName: "same.txt",
      fileSha256: await sha256Hex("content-a"),
    });
    const b = buildDeliverableContent({
      fileName: "same.txt",
      fileSha256: await sha256Hex("content-b"),
    });
    await expect(hashDeliverableContent(a)).resolves.not.toBe(
      await hashDeliverableContent(b)
    );
  });

  it("matches a fixed canonical deliverable vector", async () => {
    const content = buildDeliverableContent({
      link: "https://example.com",
      note: "done",
      fileName: "proof.png",
    });
    await expect(hashDeliverableContent(content)).resolves.toBe(
      "007d4917ffcf9d1010d5fb917f47dc69bcaae03b052f98acfb5b47f375d0bb35"
    );
  });
});

describe("sha256BytesHex / base64ToBytes", () => {
  it("hashes raw bytes", async () => {
    const bytes = new TextEncoder().encode("hello");
    await expect(sha256BytesHex(bytes)).resolves.toBe(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
    );
  });

  it("decodes base64 bytes", () => {
    expect(Array.from(base64ToBytes("aGVsbG8="))).toEqual([104, 101, 108, 108, 111]);
  });
});

describe("storeDeliverable", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    // Clean up localStorage
    if (typeof window !== "undefined") {
      window.localStorage.clear();
    }
  });

  it("stores payload locally and does not POST to backend", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        setItem: (k: string, v: string) => store.set(k, v),
        getItem: (k: string) => store.get(k) ?? null,
      },
    });

    const ok = await storeDeliverable("CABC", 2, { hash: "deadbeef", note: "hi" });

    expect(ok).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    const saved = JSON.parse(store.get("deliverable:CABC:2:deadbeef") || "{}");
    expect(saved).toMatchObject({ milestone_index: 2, hash: "deadbeef", note: "hi" });
    expect(typeof saved.stored_at).toBe("number");
  });

  it("returns false when localStorage is unavailable", async () => {
    vi.stubGlobal("window", {});
    await expect(storeDeliverable("CABC", 0, { hash: "x" })).resolves.toBe(false);
  });

  it("returns false when storage throws", async () => {
    vi.stubGlobal("window", {
      localStorage: {
        setItem: () => {
          throw new Error("quota");
        },
      },
    });
    await expect(storeDeliverable("CABC", 0, { hash: "x" })).resolves.toBe(false);
  });

  it("encodes the contract id in the default URL path", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    await storeDeliverable("C/has space", 1, { hash: "h" });
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe("/api/jobs/C%2Fhas%20space/deliverable");
  });

  it("uses apiUrl override when provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    await storeDeliverable("CABC", 0, { hash: "h" }, { apiUrl: "https://api.test/d" });
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe("https://api.test/d");
  });
});
