/**
 * deliverable_store — Canonical deliverable/evidence content hashing (#823, #1012, #1013).
 *
 * The contract records only a SHA-256 digest of delivered/evidenced content.
 * The frontend computes that digest from a canonical JSON encoding so the
 * same logical content always hashes the same way, and different content cannot
 * collision by embedding field delimiters in values.
 *
 * Canonical format (version 2):
 *   JSON.stringify of an object with only present keys in fixed order:
 *   { "fileName"?: string, "fileSha256"?: string, "link"?: string, "note"?: string, "title"?: string }
 *   - `fileSha256` is the lowercase hex SHA-256 of the attached file bytes.
 *   - Text values are included verbatim (no newline delimiter encoding).
 *
 * Changing this format changes hashes for new deliveries/evidence only.
 */

export interface DeliverablePayload {
  /** The SHA-256 hex digest that was (or will be) submitted on-chain. */
  hash: string;
  /** Optional link the freelancer provided. */
  link?: string | null;
  /** Optional note the freelancer provided. */
  note?: string | null;
  /** SHA-256 hex digest of the attached file bytes, when a file was supplied. */
  fileSha256?: string | null;
  /** Original file name. */
  fileName?: string | null;
  /** MIME type of the attached file. */
  fileType?: string | null;
}

export interface EvidencePayload {
  hash: string;
  title?: string | null;
  description?: string | null;
  note?: string | null;
  fileBase64?: string | null;
  fileType?: string | null;
  fileName?: string | null;
  fileSha256?: string | null;
}

export interface DeliverableStoreOptions {
  /** Signal to abort the off-chain upload without delaying the contract call. */
  signal?: AbortSignal;
}

/** Build the canonical string that gets hashed from the form fields. */
function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** SHA-256 hex digest of UTF-8 text. */
export async function sha256Hex(content: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content));
  return bytesToHex(digest);
}

/** SHA-256 hex digest of raw bytes. */
export async function sha256BytesHex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return bytesToHex(digest);
}

/** Decode a base64 data payload (no data: prefix) to bytes. */
export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Build the canonical string that gets hashed for a deliverable/evidence record.
 * Uses fixed key order and JSON encoding so values containing newlines or
 * delimiters cannot collision with other fields.
 */
export function buildDeliverableContent(payload: {
  title?: string | null;
  link?: string | null;
  note?: string | null;
  fileName?: string | null;
  fileSha256?: string | null;
}): string {
  const canonical: Record<string, string> = {};
  if (payload.fileName) canonical.fileName = payload.fileName;
  if (payload.fileSha256) canonical.fileSha256 = payload.fileSha256;
  if (payload.link) canonical.link = payload.link;
  if (payload.note) canonical.note = payload.note;
  if (payload.title) canonical.title = payload.title;
  return JSON.stringify(canonical);
}

/** SHA-256 hex digest of canonical deliverable content. */
export async function hashDeliverableContent(content: string): Promise<string> {
  return sha256Hex(content);
}

function storageKey(contractId: string, milestoneIndex: number, hash: string): string {
  return `deliverable:${contractId}:${milestoneIndex}:${hash}`;
}

/**
 * Persist deliverable/evidence content locally in this browser.
 *
 * The backend has no deliverable-content route (#1011), so the frontend must
 * not POST content to a non-existent endpoint. We keep the content in
 * localStorage as a best-effort local record and never block the on-chain tx.
 */
export async function storeDeliverable(
  contractId: string,
  milestoneIndex: number,
  payload: DeliverablePayload | EvidencePayload,
  options: DeliverableStoreOptions = {}
): Promise<boolean> {
  void options;
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem(
      storageKey(contractId, milestoneIndex, payload.hash),
      JSON.stringify({ milestone_index: milestoneIndex, ...payload, stored_at: Date.now() })
    );
    return true;
  } catch {
    return false;
  }
}
