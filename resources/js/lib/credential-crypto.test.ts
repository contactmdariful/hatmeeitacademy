import { describe, expect, it } from "vitest";
import { deriveKey, encryptValue, migrateRow, readRow, sameValue, tryDecrypt, type CredentialRow } from "./credential-crypto";

const row = async (k: CryptoKey, v: string): Promise<CredentialRow> => ({ name: "X", ...(await encryptValue(k, v)), ciphertext_next: null, iv_next: null, key_version: null, row_version: null });

describe("credential key migration", () => {
  it("reads an unmigrated row with the old key only", async () => {
    const oldK = await deriveKey("old-key"), nextK = await deriveKey("next-key");
    const r = await row(oldK, "secret-1");
    expect(await readRow(r, oldK, nextK)).toBe("secret-1");
    expect(await readRow(r, null, nextK)).toBeNull();
  });
  it("migrates, verifies and then reads the new copy without the old key", async () => {
    const oldK = await deriveKey("old-key"), nextK = await deriveKey("next-key");
    const r = await row(oldK, "secret-2");
    const o = await migrateRow(r, oldK, nextK);
    expect(o.status).toBe("migrated");
    const migrated = { ...r, ...(o as any).update };
    expect(migrated.ciphertext).toBe(r.ciphertext); // old copy preserved
    expect(await readRow(migrated, null, nextK)).toBe("secret-2");
  });
  it("is idempotent: a migrated row reports already", async () => {
    const oldK = await deriveKey("old-key"), nextK = await deriveKey("next-key");
    const r = await row(oldK, "s");
    const migrated = { ...r, ...(await migrateRow(r, oldK, nextK) as any).update };
    expect((await migrateRow(migrated, oldK, nextK)).status).toBe("already");
  });
  it("never marks a row migrated when the old key cannot unlock it", async () => {
    const r = await row(await deriveKey("other"), "s");
    expect((await migrateRow(r, await deriveKey("old-key"), await deriveKey("next-key"))).status).toBe("unreadable");
  });
  it("rollback (key_version cleared) reads the old copy again", async () => {
    const oldK = await deriveKey("old-key"), nextK = await deriveKey("next-key");
    const r = await row(oldK, "secret-3");
    const migrated = { ...r, ...(await migrateRow(r, oldK, nextK) as any).update };
    expect(await readRow({ ...migrated, key_version: null }, oldK, null)).toBe("secret-3");
  });
  it("falls back to the old copy if the new copy is corrupt", async () => {
    const oldK = await deriveKey("old-key"), nextK = await deriveKey("next-key");
    const r = { ...(await row(oldK, "secret-4")), key_version: 2, ciphertext_next: "AAAA", iv_next: "AAAAAAAAAAAAAAAA" };
    expect(await readRow(r, oldK, nextK)).toBe("secret-4");
  });
  it("outcome objects never contain the plaintext", async () => {
    const oldK = await deriveKey("old-key"), nextK = await deriveKey("next-key");
    const o = await migrateRow(await row(oldK, "PLAINTEXT-MARKER"), oldK, nextK);
    expect(JSON.stringify(o)).not.toContain("PLAINTEXT-MARKER");
  });
  it("compares values exactly", async () => {
    expect(sameValue("abc", "abc")).toBe(true);
    expect(sameValue("abc", "abd")).toBe(false);
    expect(sameValue("abc", "abcd")).toBe(false);
    expect(await tryDecrypt(null, "x", "y")).toBeNull();
  });
});
