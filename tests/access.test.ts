import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { AccessDenied, requireOwnCoachee, requireOwnSession } from "@/lib/security/access";
import { audit } from "@/lib/security/audit";
import { auditLog, sessions } from "@/lib/db/schema";

describe("access control", () => {
  it("a coach sees only their own coachees", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const a = await makeCoach(db);
    const b = await makeCoach(db);
    const coachee = await makeCoachee(db, cipher, a.id);
    await expect(requireOwnCoachee(db, a.actor, coachee)).resolves.toMatchObject({ id: coachee });
    await expect(requireOwnCoachee(db, b.actor, coachee)).rejects.toThrow(AccessDenied);
  });
  it("administrators and supervisors cannot open coachee records", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const a = await makeCoach(db);
    const admin = await makeCoach(db, { role: "admin" });
    const sup = await makeCoach(db, { role: "supervisor" });
    const coachee = await makeCoachee(db, cipher, a.id);
    await expect(requireOwnCoachee(db, admin.actor, coachee)).rejects.toThrow(AccessDenied);
    await expect(requireOwnCoachee(db, sup.actor, coachee)).rejects.toThrow(AccessDenied);
  });
  it("another coach cannot open a session", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const a = await makeCoach(db);
    const b = await makeCoach(db);
    const coachee = await makeCoachee(db, cipher, a.id);
    const [s] = await db.insert(sessions).values({ coachId: a.id, coacheeId: coachee, number: 1 }).returning();
    await expect(requireOwnSession(db, b.actor, s!.id)).rejects.toThrow(AccessDenied);
  });
  it("logs every read of a coachee", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const a = await makeCoach(db);
    const coachee = await makeCoachee(db, cipher, a.id);
    await requireOwnCoachee(db, a.actor, coachee);
    const rows = await db.select().from(auditLog).where(eq(auditLog.coacheeId, coachee));
    expect(rows.some((r) => r.action === "coachee.read" && r.actorId === a.id)).toBe(true);
  });
  it("audit log cannot be changed or deleted", async () => {
    const db = await createTestDb();
    await audit(db, { actorId: "x", action: "test", entity: "t" });
    // Drizzle wraps database errors; the trigger's message is on the cause.
    const reason = (e: unknown) => String((e as { cause?: Error }).cause?.message ?? (e as Error).message);
    const upd = await db.update(auditLog).set({ action: "edited" }).then(() => null, (e) => e);
    const del = await db.delete(auditLog).then(() => null, (e) => e);
    expect(reason(upd)).toMatch(/append-only/);
    expect(reason(del)).toMatch(/append-only/);
  });
});
