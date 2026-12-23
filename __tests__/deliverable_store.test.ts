import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildDeliverableContent,
  hashDeliverableContent,
  storeDeliverable,
} from "@/app/lib/deliverable_store";

describe("buildDeliverableContent", () => {
  it("includes each field when present", () => {
    expect(
      buildDeliverableContent({
        link: "https://example.com",
        note: "done",
        fileName: "proof.png",
      })
    ).toBe("link:https://example.com\nnote:done\nfile:proof.png");
  });

  it("omits absent fields", () => {
    expect(buildDeliverableContent({ link: "https://example.com" })).toBe(
      "link:https://example.com"
    );
    expect(buildDeliverableContent({ note: "n" })).toBe("note:n");
    expect(buildDeliverableContent({ fileName: "f.txt" })).toBe("file:f.txt");
  });

  it("returns empty string when all fields are empty/absent", () => {
    expect(buildDeliverableContent({})).toBe("");
    expect(buildDeliverableContent({ link: "", note: null, fileName: undefined })).toBe("");
  });
});

describe("hashDeliverableContent", () => {
  it("matches a known SHA-256 vector", async () => {
    await expect(hashDeliverableContent("hello")).resolves.toBe(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
    );
  });
});

describe("storeDeliverable", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns true on a 2xx response and sends the expected body", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);

    const ok = await storeDeliverable("CABC", 2, { hash: "deadbeef", note: "hi" });

    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/jobs/CABC/deliverable");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({
      milestone_index: 2,
      hash: "deadbeef",
      note: "hi",
    });
  });

  it("returns false on a non-2xx response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(storeDeliverable("CABC", 0, { hash: "x" })).resolves.toBe(false);
  });

  it("returns false when fetch rejects", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    await expect(storeDeliverable("CABC", 0, { hash: "x" })).resolves.toBe(false);
  });

  it("encodes the contract id in the default URL", async () => {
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
