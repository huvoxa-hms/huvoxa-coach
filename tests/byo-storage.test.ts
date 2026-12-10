import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, testCipher } from "./helpers";
import { checkEndpoint, RoutedStorage, connectionsFor, removeConnection } from "@/lib/pipeline/byo-storage";
import { MemoryStorage } from "@/lib/pipeline/storage";
import { storageConnections } from "@/lib/db/schema";
import { createOrganisation, adjustPool, inviteMember, orgsForEmail } from "@/lib/team/service";
import { organisations, user } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

process.env.ADMIN_EMAILS = "boss@example.test";
const admin = { id: "admin-1", email: "boss@example.test" };

describe("bring-your-own storage", () => {
  it("only accepts public https endpoints", async () => {
    await expect(checkEndpoint("http://example.com")).rejects.toThrow(/https/);
    await expect(checkEndpoint("https://localhost")).rejects.toThrow(/public/);
    await expect(checkEndpoint("https://127.0.0.1")).rejects.toThrow(/public/);
    await expect(checkEndpoint("https://10.1.2.3")).rejects.toThrow(/public/);
    await expect(checkEndpoint("https://169.254.169.254")).rejects.toThrow(/public/);
    await expect(checkEndpoint("https://user:pw@8.8.8.8")).rejects.toThrow(/username/);
    await expect(checkEndpoint("not a url")).rejects.toThrow(/web address/);
    expect(await checkEndpoint("https://8.8.8.8/path")).toBe("https://8.8.8.8");
  });
  it("routes keys by prefix and falls back to the platform bucket", async () => {
    const db = await createTestDb(); const cipher = testCipher();
    const c = await makeCoach(db);
    const platform = new MemoryStorage();
    const r = new RoutedStorage(db, cipher, () => platform);
    expect(await r.prefixFor(c.id)).toBe("");
    await r.put("audio/x/1.webm", new Uint8Array([1]), "audio/webm");
    expect(platform.objects.has("audio/x/1.webm")).toBe(true);
    await r.delete("audio/x/1.webm");
    expect(platform.objects.size).toBe(0);
    const [row] = await db.insert(storageConnections).values({ coachId: c.id, endpoint: "https://8.8.8.8", bucket: "b", accessKeyEnc: cipher.encrypt("k"), secretEnc: cipher.encrypt("s"), verifiedAt: new Date() }).returning();
    expect(await r.prefixFor(c.id)).toBe(`c-${row!.id}/`);
    expect((await connectionsFor(db, c.id)).own?.bucket).toBe("b");
    expect(JSON.stringify(await connectionsFor(db, c.id))).not.toMatch(/Enc|secret/i);
    // someone else's connection is never used for this coach
    const other = await makeCoach(db);
    expect(await r.prefixFor(other.id)).toBe("");
    await expect(removeConnection(db, other.id, row!.id)).rejects.toThrow(/Not your/);
    // a key for a connection that does not exist is refused, never sent to the platform bucket
    await expect(r.delete("c-missing/audio/x")).rejects.toThrow(/no longer exists/);
    expect(platform.objects.size).toBe(0);
  });
  it("a team bucket is used by members; the admin can adjust the pool", async () => {
    const db = await createTestDb(); const cipher = testCipher();
    const owner = await makeCoach(db); const member = await makeCoach(db);
    const email = async (id: string) => (await db.select({ e: user.email }).from(user).where(eq(user.id, id)))[0]!.e;
    const orgId = await createOrganisation(db, admin, "T", await email(owner.id), 3);
    await inviteMember(db, { id: owner.id, email: await email(owner.id) }, orgId, await email(member.id));
    expect((await orgsForEmail(db, await email(member.id))).length).toBe(1);
    const [row] = await db.insert(storageConnections).values({ coachId: owner.id, orgId, endpoint: "https://8.8.8.8", bucket: "team", accessKeyEnc: cipher.encrypt("k"), secretEnc: cipher.encrypt("s"), verifiedAt: new Date() }).returning();
    const r = new RoutedStorage(db, cipher, () => new MemoryStorage());
    expect(await r.prefixFor(member.id)).toBe(`c-${row!.id}/`);
    await adjustPool(db, admin, orgId, 20, "test credits");
    await expect(adjustPool(db, admin, orgId, -50, "x")).rejects.toThrow(/below zero/);
    await expect(adjustPool(db, { id: "z", email: "z@example.test" }, orgId, 5, "x")).rejects.toThrow();
    expect((await db.select().from(organisations).where(eq(organisations.id, orgId)))[0]!.creditsPool).toBe(20);
  });
});
