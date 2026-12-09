import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Field-level encryption (AES-256-GCM).
 *
 * Envelope format:  v1.<keyId>.<iv>.<tag>.<ciphertext>   (base64url parts)
 *
 * - keyId is the first 8 hex chars of sha256(key), so a rotated key can be recognised.
 * - DATA_ENCRYPTION_KEY encrypts new data. DATA_ENCRYPTION_KEY_PREVIOUS (optional) still decrypts old data
 *   during a rotation. See docs/OPERATIONS.md.
 */

export type Cipher = {
  encrypt(plain: string): string;
  decrypt(envelope: string): string;
  encryptJson(value: unknown): string;
  decryptJson<T>(envelope: string): T;
};

function parseKey(b64: string, name: string): Buffer {
  const key = Buffer.from(b64, "base64");
  if (key.length !== 32) throw new Error(`${name} must be 32 bytes, base64 encoded (got ${key.length})`);
  return key;
}

const keyId = (key: Buffer) => createHash("sha256").update(key).digest("hex").slice(0, 8);
const b64u = (b: Buffer) => b.toString("base64url");

export function createCipher(currentKeyB64: string, previousKeysB64: string[] = []): Cipher {
  const current = parseKey(currentKeyB64, "DATA_ENCRYPTION_KEY");
  const ring = new Map<string, Buffer>();
  ring.set(keyId(current), current);
  previousKeysB64.forEach((k, i) => {
    const key = parseKey(k, `DATA_ENCRYPTION_KEY_PREVIOUS[${i}]`);
    ring.set(keyId(key), key);
  });

  const encrypt = (plain: string): string => {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", current, iv);
    const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
    return ["v1", keyId(current), b64u(iv), b64u(c.getAuthTag()), b64u(ct)].join(".");
  };

  const decrypt = (envelope: string): string => {
    const parts = envelope.split(".");
    if (parts.length !== 5 || parts[0] !== "v1") throw new Error("Unrecognised encryption envelope");
    const [, kid, iv, tag, ct] = parts as [string, string, string, string, string];
    const key = ring.get(kid);
    if (!key) throw new Error("No key available for this data (was the key rotated without keeping the previous one?)");
    const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
  };

  return {
    encrypt,
    decrypt,
    encryptJson: (v) => encrypt(JSON.stringify(v)),
    decryptJson: <T>(e: string) => JSON.parse(decrypt(e)) as T,
  };
}

let defaultCipher: Cipher | undefined;

/** The app-wide cipher, built from environment variables on first use. */
export function getCipher(): Cipher {
  if (defaultCipher) return defaultCipher;
  const key = process.env.DATA_ENCRYPTION_KEY;
  if (!key) throw new Error("DATA_ENCRYPTION_KEY is not set");
  const prev = (process.env.DATA_ENCRYPTION_KEY_PREVIOUS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  defaultCipher = createCipher(key, prev);
  return defaultCipher;
}

export const sha256Hex = (s: string) => createHash("sha256").update(s).digest("hex");

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Shows only the last four characters of a secret, e.g. for a saved API key. */
export const last4 = (secret: string) => secret.slice(-4);
