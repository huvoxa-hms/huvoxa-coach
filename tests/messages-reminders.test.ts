import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, testCipher } from "./helpers";
import { coachees, questionnaireResponses } from "@/lib/db/schema";
import { createCoacheeAccess } from "@/lib/phase2/coachee-app";
import { sendFromCoach, sendFromCoachee, threadForCoach, threadForCoachee, unreadFromCoachees } from "@/lib/messages/service";
import { MemoryContactStore, readUnsubscribeToken, setContactsForTests, unsubscribeToken } from "@/lib/contacts/store";
import { sendEmailReminders } from "@/lib/reminders/service";
import { createRound, addRater } from "@/lib/hds360/service";
import { deleteCoachee } from "@/lib/retention/coachee";

const mailbox = () => { const sent: { to: string; subject: string; text: string }[] = []; return { sent, mail: async (m: { to: string; subject: string; text: string }) => { sent.push(m); } }; };

describe("messages", () => {
  it("encrypts, shows each side the other's messages, and tracks unread", async () => {
    const db = await createTestDb(); const cipher = testCipher(); const coach = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    const { token } = await createCoacheeAccess(db, coach.actor, c!.id);
    await sendFromCoach(db, cipher, coach.actor, c!.id, "Welcome. How is the week?");
    const first = await sendFromCoachee(db, cipher, token, "Busy, but good.");
    const second = await sendFromCoachee(db, cipher, token, "One more thing.");
    expect(first.firstUnread).toBe(true);
    expect(second.firstUnread).toBe(false);
    expect((await unreadFromCoachees(db, coach.id))[c!.id]).toBe(2);
    const forCoach = await threadForCoach(db, cipher, coach.actor, c!.id);
    expect(forCoach.map((m) => m.text)).toEqual(["Welcome. How is the week?", "Busy, but good.", "One more thing."]);
    expect(await unreadFromCoachees(db, coach.id)).toEqual({});
    expect((await threadForCoachee(db, cipher, token)).length).toBe(3);
  });
  it("rejects empty, oversized and bad-link messages", async () => {
    const db = await createTestDb(); const cipher = testCipher(); const coach = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    await expect(sendFromCoach(db, cipher, coach.actor, c!.id, "  ")).rejects.toThrow();
    await expect(sendFromCoach(db, cipher, coach.actor, c!.id, "x".repeat(2001))).rejects.toThrow();
    await expect(sendFromCoachee(db, cipher, "bad", "hi")).rejects.toThrow();
  });
});

describe("email reminders", () => {
  it("unsubscribe tokens verify and cannot be forged", () => {
    const t = unsubscribeToken("abc", "secret");
    expect(readUnsubscribeToken(t, "secret")).toBe("abc");
    expect(readUnsubscribeToken(t.replace("abc", "abd"), "secret")).toBeNull();
    expect(readUnsubscribeToken("nonsense", "secret")).toBeNull();
  });
  it("reminds a coachee only when something is waiting, generic text, at most every 3 days, never after unsubscribe", async () => {
    const db = await createTestDb(); const cipher = testCipher(); const coach = await makeCoach(db);
    const contacts = new MemoryContactStore(); const { sent, mail } = mailbox();
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Confidential Name" }).returning();
    await contacts.put("coachee", c!.id, "Coachee@Example.test");
    expect((await sendEmailReminders(db, cipher, contacts, mail)).coachees).toBe(0);
    await db.insert(questionnaireResponses).values({ coacheeId: c!.id, coachId: coach.id, questionnaireId: "needs-analysis" });
    const r = await sendEmailReminders(db, cipher, contacts, mail);
    expect(r.coachees).toBe(1);
    expect(sent[0]!.to).toBe("coachee@example.test");
    expect(sent[0]!.text).not.toMatch(/Confidential Name|needs/i);
    expect(sent[0]!.text).toMatch(/unsubscribe\//);
    expect((await sendEmailReminders(db, cipher, contacts, mail)).coachees).toBe(0);
    const later = new Date(Date.now() + 4 * 86_400_000);
    await contacts.unsubscribe(contacts.rows[0]!.id);
    expect((await sendEmailReminders(db, cipher, contacts, mail, later)).coachees).toBe(0);
  });
  it("reminds an unfinished rater with their link after 3 days, not before", async () => {
    const db = await createTestDb(); const cipher = testCipher(); const coach = await makeCoach(db);
    const contacts = new MemoryContactStore(); const { sent, mail } = mailbox();
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    const round = await createRound(db, coach.actor, c!.id, "Round 1");
    const token = await addRater(db, cipher, coach.actor, c!.id, round, "peer", "Sam");
    const { threesixtyRaters } = await import("@/lib/db/schema");
    const { sha256Hex } = await import("@/lib/security/crypto");
    const { eq } = await import("drizzle-orm");
    const [r] = await db.select().from(threesixtyRaters).where(eq(threesixtyRaters.tokenHash, sha256Hex(token)));
    await contacts.put("rater", r!.id, "rater@example.test");
    expect((await sendEmailReminders(db, cipher, contacts, mail)).raters).toBe(0);
    const out = await sendEmailReminders(db, cipher, contacts, mail, new Date(Date.now() + 4 * 86_400_000));
    expect(out.raters).toBe(1);
    expect(sent[0]!.text).toContain(`/r/${token}`);
  });
  it("deleting a coachee removes their stored addresses too", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    const contacts = new MemoryContactStore(); setContactsForTests(contacts);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    await contacts.put("coachee", c!.id, "a@example.test");
    await deleteCoachee(db, { delete: async () => true } as never, coach.id, c!.id);
    expect(contacts.rows.length).toBe(0);
    setContactsForTests(undefined);
  });
});
