// Pure AES-GCM helpers for the credential store (no database, no env). Server code passes keys in.
// Shared by credentials.server.ts and its tests; contains no secret values.

const enc = new TextEncoder();
const dec = new TextDecoder();
export const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Same derivation as the original store: SHA-256 of the raw key string → AES-256-GCM key. */
export async function deriveKey(raw: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest("SHA-256", enc.encode(raw));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptValue(key: CryptoKey, value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(value)));
  return { ciphertext: b64(ct), iv: b64(iv) };
}

/** Returns the plaintext, or null when the key does not match / data is empty or corrupt. */
export async function tryDecrypt(key: CryptoKey | null, ciphertext: string | null | undefined, iv: string | null | undefined): Promise<string | null> {
  if (!key || !ciphertext || !iv) return null;
  try { return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, unb64(ciphertext))); }
  catch { return null; }
}

/** Constant-time comparison of two strings (length leak only). */
export function sameValue(a: string, b: string): boolean {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export type CredentialRow = { name: string; ciphertext: string; iv: string; ciphertext_next: string | null; iv_next: string | null; key_version: number | null; row_version: number | null };

/** Dual-key read: migrated rows prefer the new copy; otherwise the old copy; never throws. */
export async function readRow(row: CredentialRow, oldKey: CryptoKey | null, nextKey: CryptoKey | null): Promise<string | null> {
  if (row.key_version === 2) {
    const v = await tryDecrypt(nextKey, row.ciphertext_next, row.iv_next);
    if (v !== null) return v;
  }
  return tryDecrypt(oldKey, row.ciphertext, row.iv);
}

export type MigrationOutcome = { status: "migrated"; update: { ciphertext_next: string; iv_next: string; key_version: 2 } } | { status: "already" | "unreadable" | "verify_failed" };

/** Re-encrypts one row with the new key and verifies the new copy before allowing it to be marked migrated. */
export async function migrateRow(row: CredentialRow, oldKey: CryptoKey, nextKey: CryptoKey): Promise<MigrationOutcome> {
  if (row.key_version === 2 && (await tryDecrypt(nextKey, row.ciphertext_next, row.iv_next)) !== null) return { status: "already" };
  const plain = await tryDecrypt(oldKey, row.ciphertext, row.iv);
  if (plain === null) return { status: "unreadable" };
  const next = await encryptValue(nextKey, plain);
  const check = await tryDecrypt(nextKey, next.ciphertext, next.iv);
  if (check === null || !sameValue(check, plain)) return { status: "verify_failed" };
  return { status: "migrated", update: { ciphertext_next: next.ciphertext, iv_next: next.iv, key_version: 2 } };
}
