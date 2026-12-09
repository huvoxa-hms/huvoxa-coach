import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { sessions } from "@/lib/db/schema";

type Status = (typeof sessions.$inferSelect)["status"];

/** The only legal moves between session states. Anything else is a bug and is refused. */
const ALLOWED: Record<Status, Status[]> = {
  planned: ["briefed", "notes_only"],
  briefed: ["consented", "notes_only"],
  consented: ["recording", "notes_only"],
  recording: ["processing", "notes_only"],
  processing: ["awaiting_approval", "notes_only"],
  awaiting_approval: ["analysed", "notes_only"],
  // No-recording mode (a coachee declines): a notes-based debrief is still possible.
  notes_only: ["analysed"],
  analysed: ["closed"],
  closed: [],
};

export const canMove = (from: Status, to: Status) => ALLOWED[from].includes(to);

export async function moveSession(db: Db, sessionId: string, to: Status) {
  const [s] = await db.select().from(sessions).where(eq(sessions.id, sessionId)).limit(1);
  if (!s) throw new Error("Session not found");
  if (!canMove(s.status, to)) throw new Error(`A session cannot move from "${s.status}" to "${to}"`);
  const patch: Partial<typeof sessions.$inferInsert> = { status: to };
  if (to === "recording") patch.startedAt = new Date();
  if (to === "processing") patch.endedAt = new Date();
  await db.update(sessions).set(patch).where(eq(sessions.id, sessionId));
}
