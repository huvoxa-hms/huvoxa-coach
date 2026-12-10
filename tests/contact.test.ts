import { describe, expect, it } from "vitest";
import { createTestDb, testCipher } from "./helpers";
import { listContactRequests, submitContact } from "@/lib/contact/service";
import { contactRequests } from "@/lib/db/schema";

const cipher = testCipher();
const base = { kind: "find_coach", name: "Amira", email: "amira@example.test", country: "United Arab Emirates", city: "Dubai", mode: "either", agreed: true };

describe("contact requests", () => {
  it("stores a coach request encrypted and lists it for the admin", async () => {
    const db = await createTestDb();
    await submitContact(db, cipher, { ...base, message: "Leadership, evenings" });
    const [raw] = await db.select().from(contactRequests);
    expect(raw!.payloadEnc).not.toContain("amira");
    expect(raw!.mode).toBe("either");
    const list = await listContactRequests(db, cipher);
    expect(list[0]).toMatchObject({ name: "Amira", country: "United Arab Emirates", city: "Dubai", mode: "either" });
  });
  it("needs location and mode to find a coach, consent, a real email", async () => {
    const db = await createTestDb();
    await expect(submitContact(db, cipher, { ...base, country: "" })).rejects.toThrow(/country/);
    await expect(submitContact(db, cipher, { ...base, mode: "" })).rejects.toThrow();
    await expect(submitContact(db, cipher, { ...base, agreed: false })).rejects.toThrow();
    await expect(submitContact(db, cipher, { ...base, email: "nope" })).rejects.toThrow();
    await expect(submitContact(db, cipher, { ...base, kind: "coach_access", message: "" })).rejects.toThrow();
  });
  it("ignores bots and limits repeats", async () => {
    const db = await createTestDb();
    await submitContact(db, cipher, { ...base, honeypot: "http://spam" });
    expect(await db.select().from(contactRequests)).toHaveLength(0);
    for (let i = 0; i < 3; i++) await submitContact(db, cipher, base);
    await expect(submitContact(db, cipher, base)).rejects.toThrow(/already/);
  });
});
