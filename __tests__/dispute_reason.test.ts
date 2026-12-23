import { describe, it, expect } from "vitest";
import {
  hashDisputeReason,
  buildDisputeReasonBackupText,
  disputeReasonBackupFilename,
} from "@/app/lib/dispute_reason";

describe("dispute reason backup", () => {
  it("hashes the trimmed reason with SHA-256 as hex", async () => {
    const hashed = await hashDisputeReason("  deliverable missing  ");
    const expected = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode("deliverable missing")
    );
    const expectedHex = Array.from(new Uint8Array(expected), (b) =>
      b.toString(16).padStart(2, "0")
    ).join("");
    expect(hashed).toBe(expectedHex);
  });

  it("builds the backup text with the 0x-prefixed hash and trimmed reason", () => {
    const hash = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2";
    const text = buildDisputeReasonBackupText("  work never delivered  ", hash);
    expect(text).toBe("Dispute Reason\n\nHash: 0x" + hash + "\n\nText:\nwork never delivered\n");
  });

  it("keys the filename on the first 12 hash characters", () => {
    const hash = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2";
    expect(disputeReasonBackupFilename(hash)).toBe("dispute-reason-a1b2c3d4e5f6.txt");
  });
});
