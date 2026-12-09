import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { createCipher } from "@/lib/security/crypto";

const key = () => randomBytes(32).toString("base64");

describe("field encryption", () => {
  it("round-trips text and JSON", () => {
    const c = createCipher(key());
    expect(c.decrypt(c.encrypt("Thandi Nkosi"))).toBe("Thandi Nkosi");
    expect(c.decryptJson<{ a: number }>(c.encryptJson({ a: 1 }))).toEqual({ a: 1 });
  });
  it("never repeats a ciphertext for the same input", () => {
    const c = createCipher(key());
    expect(c.encrypt("x")).not.toBe(c.encrypt("x"));
  });
  it("does not contain the plain text", () => {
    const c = createCipher(key());
    expect(c.encrypt("Meridian Foods")).not.toContain("Meridian");
  });
  it("detects tampering", () => {
    const c = createCipher(key());
    const e = c.encrypt("secret");
    const parts = e.split(".");
    parts[4] = Buffer.from("tampered").toString("base64url");
    expect(() => c.decrypt(parts.join("."))).toThrow();
  });
  it("cannot be read with a different key", () => {
    const e = createCipher(key()).encrypt("secret");
    expect(() => createCipher(key()).decrypt(e)).toThrow();
  });
  it("supports key rotation: old data stays readable, new data uses the new key", () => {
    const oldKey = key();
    const newKey = key();
    const old = createCipher(oldKey).encrypt("kept");
    const rotated = createCipher(newKey, [oldKey]);
    expect(rotated.decrypt(old)).toBe("kept");
    expect(createCipher(newKey).decrypt(rotated.encrypt("fresh"))).toBe("fresh");
  });
  it("rejects a key of the wrong length", () => {
    expect(() => createCipher(Buffer.from("short").toString("base64"))).toThrow(/32 bytes/);
  });
});
