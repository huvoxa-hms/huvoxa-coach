import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { coachProfiles, coachees } from "@/lib/db/schema";
import { and, isNull } from "drizzle-orm";
import { getCipher, safeEqual } from "@/lib/security/crypto";
import { reviewCoachee } from "@/lib/watch/advice";
import { findForAll } from "@/lib/resources/service";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Weekly AI watch. Only for coaches who switched "Weekly AI review" on. A coachee is reviewed only if what the app
 * detected has changed since the last review, and the resource search is capped per coach, so cost stays bounded.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || !safeEqual(given, secret)) return new Response("Unauthorized", { status: 401 });
  const db = getDb(), cipher = getCipher();
  const coaches = await db.select().from(coachProfiles).where(eq(coachProfiles.weeklyAiReview, true));
  let reviews = 0, found = 0, skipped = 0;
  for (const p of coaches) {
    if (p.suspendedAt || !p.registrationAcceptedAt) continue;
    const actor = { userId: p.userId, role: "coach" as const };
    try {
      const cs = await db.select().from(coachees).where(and(eq(coachees.coachId, p.userId), isNull(coachees.deletedAt)));
      for (const c of cs.filter((x) => x.status !== "example").slice(0, 10)) if ((await reviewCoachee({ db, cipher }, actor, c.id)) === "created") reviews++;
      found += (await findForAll({ db, cipher }, actor, 3)).added;
    } catch { skipped++; } // out of credits, no key, etc.: skip this coach, carry on
  }
  return Response.json({ coaches: coaches.length, reviews, found, skipped });
}
