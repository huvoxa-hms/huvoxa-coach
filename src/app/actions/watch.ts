"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireCoach } from "@/lib/auth/session";
import { getCipher } from "@/lib/security/crypto";
import { coachProfiles, coachInsights } from "@/lib/db/schema";
import { and } from "drizzle-orm";
import { reviewCoachee } from "@/lib/watch/advice";
import { addResource, archiveResource, decideSuggestion, findForAll, findForCoachee, shareResource } from "@/lib/resources/service";
import { db, fail, str } from "./common";

const deps = () => ({ db: db(), cipher: getCipher() });
const back = (f: FormData, dflt: string) => str(f, "back") || dflt;

export async function reviewCoacheeAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  const to = back(f, "/insights");
  try { const r = await reviewCoachee(deps(), actor, coacheeId, { force: true }); void r; } catch (e) { return fail(to, e); }
  redirect(`${to}${to.includes("?") ? "&" : "?"}done=review`);
}

export async function dismissInsightAction(id: string, f: FormData) {
  const { actor } = await requireCoach();
  await db().update(coachInsights).set({ dismissedAt: new Date() }).where(and(eq(coachInsights.id, id), eq(coachInsights.coachId, actor.userId)));
  redirect(back(f, "/insights"));
}

export async function addResourceAction(f: FormData) {
  const { actor } = await requireCoach();
  const to = back(f, "/resources");
  let id: string;
  try { id = await addResource(db(), actor, { title: str(f, "title"), url: str(f, "url"), kind: str(f, "kind"), note: str(f, "note"), topic: str(f, "topic") }); } catch (e) { return fail(to, e); }
  // Optional: share straight away.
  const who = str(f, "audience");
  try {
    if (who === "all") await shareResource(db(), actor, id, "all");
    else if (who === "selected") await shareResource(db(), actor, id, f.getAll("c").map(String));
  } catch (e) { return fail(to, e); }
  redirect(`${to}${to.includes("?") ? "&" : "?"}done=added`);
}

export async function shareResourceAction(id: string, f: FormData) {
  const { actor } = await requireCoach();
  const to = back(f, "/resources");
  try { await shareResource(db(), actor, id, str(f, "audience") === "all" ? "all" : f.getAll("c").map(String)); } catch (e) { return fail(to, e); }
  redirect(`${to}${to.includes("?") ? "&" : "?"}done=shared`);
}

export async function archiveResourceAction(id: string, f: FormData) {
  const { actor } = await requireCoach();
  try { await archiveResource(db(), actor, id); } catch (e) { return fail(back(f, "/resources"), e); }
  redirect(back(f, "/resources"));
}

export async function decideSuggestionAction(audienceId: string, decision: "share" | "dismiss", f: FormData) {
  const { actor } = await requireCoach();
  const to = back(f, "/resources?tab=suggested");
  try { await decideSuggestion(db(), actor, audienceId, decision); } catch (e) { return fail(to, e); }
  redirect(to);
}

/** Search now. With a coachee id it searches for that person; otherwise for the whole caseload (capped). */
export async function findResourcesAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  const to = back(f, "/resources?tab=suggested");
  let n = 0;
  try {
    if (coacheeId) n = await findForCoachee(deps(), actor, coacheeId);
    else n = (await findForAll(deps(), actor)).added;
  } catch (e) { return fail(to, e); }
  redirect(`${to}${to.includes("?") ? "&" : "?"}found=${n}`);
}

export async function setWeeklyReviewAction(on: boolean, f: FormData) {
  const { actor } = await requireCoach();
  await db().update(coachProfiles).set({ weeklyAiReview: on }).where(eq(coachProfiles.userId, actor.userId));
  redirect(back(f, "/insights"));
}
