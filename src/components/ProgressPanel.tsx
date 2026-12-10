import Link from "next/link";
import { Lines } from "@/components/charts";
import { ACTIVITIES } from "@/lib/model/activities";
import { assignActivityAction, coachRateGoalAction, removeActivityAction } from "@/app/actions/phase2";

const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export type ProgressData = {
  ratings: { rating: number; createdAt: Date }[];
  commitments: { open: number; kept: number; notKept: number };
  activities: { id: string; status: string; dueOn: Date | null; doneAt: Date | null; reflection: string; def?: { title: string; minutes: number } }[];
  rounds: number;
};

export default function ProgressPanel({ coacheeId, data }: { coacheeId: string; data: ProgressData }) {
  const { ratings, commitments: c, activities } = data;
  const closed = c.kept + c.notKept;
  return (
    <div className="panel" id="progress">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 style={{ margin: 0 }}>Progress and homework</h2>
        <span className="row"><Link className="btn ghost" href={`/coachees/${coacheeId}/360`}>HDS 360{data.rounds ? ` (${data.rounds})` : ""}</Link><Link className="btn ghost" href={`/coachees/${coacheeId}/report`}>Progress report</Link></span>
      </div>
      <div className="grid" style={{ marginTop: 12 }}>
        <div className="card">
          <strong>Confidence in the goal</strong>
          <p className="note" style={{ margin: "2px 0 6px" }}>0 to 10. The coachee rates it from their page; you can add a rating too.</p>
          {ratings.length > 1 ? <Lines labels={ratings.map((r) => fmt(r.createdAt))} series={[{ name: "Confidence", values: ratings.map((r) => r.rating) }]} max={10} />
            : ratings.length === 1 ? <p>Latest: <strong>{ratings[0]!.rating}</strong> of 10 ({fmt(ratings[0]!.createdAt)}). A trend appears after the second rating.</p> : <p className="note">No ratings yet.</p>}
          <form action={coachRateGoalAction.bind(null, coacheeId)} className="row">
            <select name="rating" aria-label="Rating" defaultValue="5">{Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}</option>)}</select>
            <button className="btn ghost">Add a rating</button>
          </form>
        </div>
        <div className="card">
          <strong>Experiments</strong>
          <div style={{ display: "flex", height: 16, borderRadius: 8, overflow: "hidden", background: "var(--soft)", margin: "10px 0 6px" }} role="img" aria-label={`${c.kept} kept, ${c.notKept} not kept, ${c.open} open`}>
            {c.kept ? <span style={{ flex: c.kept, background: "var(--ok)" }} /> : null}{c.notKept ? <span style={{ flex: c.notKept, background: "var(--warn)" }} /> : null}{c.open ? <span style={{ flex: c.open, background: "var(--line)" }} /> : null}
          </div>
          <p className="note" style={{ margin: 0 }}>{c.kept} kept, {c.notKept} not kept, {c.open} open{closed ? ` (${Math.round((c.kept / closed) * 100)}% of closed experiments kept)` : ""}.</p>
        </div>
      </div>

      <h3 style={{ margin: "16px 0 6px" }}>Activities</h3>
      <form action={assignActivityAction.bind(null, coacheeId)} className="row">
        <select name="activity" aria-label="Activity" style={{ width: 300 }}>{ACTIVITIES.map((a) => <option key={a.id} value={a.id}>{a.title} ({a.minutes} min, {a.focus})</option>)}</select>
        <select name="days" aria-label="Due" defaultValue="7"><option value="3">Due in 3 days</option><option value="7">Due in 7 days</option><option value="14">Due in 14 days</option><option value="0">No due date</option></select>
        <button className="btn">Set for coachee</button>
      </form>
      {activities.length ? (
        <ul className="clean" style={{ marginTop: 8 }}>{activities.map((a) => (
          <li key={a.id} style={{ margin: "8px 0" }}>
            <strong>{a.def?.title}</strong> <span className={`pill ${a.status === "done" ? "ok" : a.dueOn && a.dueOn < new Date() ? "bad" : ""}`}>{a.status === "done" ? `done ${a.doneAt ? fmt(a.doneAt) : ""}` : a.dueOn ? `due ${fmt(a.dueOn)}` : "set"}</span>
            {a.status === "assigned" ? <form action={removeActivityAction.bind(null, coacheeId, a.id)} style={{ display: "inline" }}> <button className="btn ghost">Remove</button></form> : null}
            {a.reflection ? <div className="note" style={{ whiteSpace: "pre-line" }}>{a.reflection}</div> : null}
          </li>))}</ul>
      ) : <p className="note">Nothing set yet.</p>}
    </div>
  );
}
