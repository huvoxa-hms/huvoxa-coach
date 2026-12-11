import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import Shell from "@/components/Shell";
import ReportStory from "@/components/ReportStory";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachProfiles } from "@/lib/db/schema";
import { MAPPABLE } from "@/lib/assessments/model-map";
import { catalogueItem } from "@/lib/assessments/catalogue";
import { loadWalkthrough } from "@/lib/walkthrough/service";

export const metadata = { title: "Results walkthrough" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ present?: string }> }) {
  const { id } = await params;
  const { present } = await searchParams;
  const { name, actor } = await requireCoach();
  const db = getDb();
  let w;
  try { w = await loadWalkthrough(db, actor, id); } catch { notFound(); }
  const [profile] = await db.select({ mode: coachProfiles.aiMode, credits: coachProfiles.creditsBalance }).from(coachProfiles).where(eq(coachProfiles.userId, actor.userId)).limit(1);
  const have = MAPPABLE.filter((x) => w.scores[x.id]);
  const list = (have.length ? have : MAPPABLE).map((x) => ({ id: x.id, name: catalogueItem(x.id)!.name }));
  return (
    <Shell name={name}>
      <p className="note"><Link href={`/coachees/${id}`}>Back to coachee</Link></p>
      <h1>Results walkthrough</h1>
      <p className="lead">All of this coachee&apos;s results, read together with their job level, goal and pre-coaching answers. {have.length ? "" : "No assessment results yet. Choose an assessment and enter the scores on step 1, or import them on the Insights tab."}</p>
      <ReportStory
        startPresent={present === "1"}
        assessments={list}
        coachee={{ id, role: w.role, scores: have.length ? w.scores : {}, gaps: w.gaps, goal: w.goal, credits: profile?.mode === "managed" ? profile.credits : null }}
      />
    </Shell>
  );
}
