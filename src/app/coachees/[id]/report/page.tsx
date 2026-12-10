import Link from "next/link";
import { eq } from "drizzle-orm";
import Shell from "@/components/Shell";
import PrintButton from "@/components/PrintButton";
import { Lines } from "@/components/charts";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { commitments, goals } from "@/lib/db/schema";
import { getCipher } from "@/lib/security/crypto";
import { requireOwnCoachee } from "@/lib/security/access";
import { activitiesForCoach, listGoalRatings } from "@/lib/progress/service";
import { listForCoach } from "@/lib/questionnaires/service";
import { listRounds, roundReport } from "@/lib/hds360/service";
import { getType } from "@/lib/model/coaching-types";
import { getQuestionnaire } from "@/lib/questionnaires/defs";
import { STATUS_LABEL } from "@/lib/hds360/score";

export const dynamic = "force-dynamic";
export const metadata = { title: "Progress report" };
const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** A progress summary the coach can share with the coachee or a sponsor. It holds no session content and no names. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor, name } = await requireCoach();
  const db = getDb(); const cipher = getCipher();
  const c = await requireOwnCoachee(db, actor, id);
  const [goal] = await db.select().from(goals).where(eq(goals.coacheeId, id)).limit(1);
  const ratings = await listGoalRatings(db, id);
  const cms = await db.select().from(commitments).where(eq(commitments.coacheeId, id));
  const acts = await activitiesForCoach(db, cipher, actor, id);
  const q = await listForCoach(db, cipher, actor, id);
  const rounds = await listRounds(db, cipher, actor, id);
  const closed = rounds.find((r) => r.status === "closed");
  const rep = closed ? await roundReport(db, cipher, actor, id, closed.id) : null;
  const needs = q.done.filter((x) => x.questionnaireId === "needs-analysis").sort((a, b) => +a.completedAt - +b.completedAt);
  const kept = cms.filter((x) => x.status === "kept").length, notKept = cms.filter((x) => x.status === "not_kept").length;
  const type = getType(c.coachingType);
  return (
    <Shell name={name}>
      <p className="note no-print"><Link href={`/coachees/${id}`}>{c.label}</Link></p>
      <div className="row" style={{ justifyContent: "space-between" }}><h1 style={{ margin: 0 }}>Progress report: {c.label}</h1><PrintButton /></div>
      <p className="lead">{type ? `${type.name}. ` : ""}Prepared {fmt(new Date())}. Summary of progress only: no session content, names or recordings.</p>
      <div className="panel"><h2>Goal</h2>{goal ? <p>{goal.text}</p> : <p className="note">No goal recorded.</p>}
        {ratings.length > 1 ? <><h3>Confidence in reaching it (0 to 10)</h3><Lines labels={ratings.map((r) => fmt(r.createdAt))} series={[{ name: "Confidence", values: ratings.map((r) => r.rating) }]} max={10} /></> : null}
      </div>
      <div className="panel"><h2>Actions</h2><p>{kept} experiments kept, {notKept} not kept, {cms.length - kept - notKept} open. {acts.filter((a) => a.status === "done").length} of {acts.length} activities done.</p></div>
      {needs.length ? (
        <div className="panel"><h2>Needs analysis</h2>
          <p className="note">Average gap between importance and satisfaction across the areas, lower is better.</p>
          <Lines labels={needs.map((x) => fmt(x.completedAt))} max={10} series={[{ name: "Average gap", values: needs.map((x) => Math.max(0, Math.round(((x.scores.domains ?? []).reduce((t, d) => t + d.gap, 0) / Math.max(1, (x.scores.domains ?? []).length)) * 10) / 10)) }, { name: "Average satisfaction", values: needs.map((x) => Math.round(((x.scores.domains ?? []).reduce((t, d) => t + d.satisfaction, 0) / Math.max(1, (x.scores.domains ?? []).length)) * 10) / 10) }]} />
        </div>
      ) : null}
      {q.done.length ? <div className="panel"><h2>Questionnaires completed</h2><ul className="clean">{q.done.map((x) => <li key={x.id}>{getQuestionnaire(x.questionnaireId)?.name} <span className="note">{fmt(x.completedAt)}</span></li>)}</ul></div> : null}
      {rep && rep.hds && rep.result.enough ? (
        <div className="panel"><h2>HDS 360</h2>
          <p>{rep.result.summary.blind} blind spots, {rep.result.summary.acknowledged} acknowledged, {rep.result.summary.selfCritical} self-critical, {rep.result.summary.none} no signal. Development focus: {rep.result.derailers.filter((d) => d.status === "blind").map((d) => d.label).join(", ") || "none flagged"}.</p>
          <p className="note">{STATUS_LABEL.blind}: low self, high observers. Full detail is in the practitioner debrief.</p>
        </div>
      ) : null}
    </Shell>
  );
}
