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
  const doneActs = activities.filter((a) => a.status === "done").length;
  const hasAny = ratings.length > 0 || c.kept + c.notKept + c.open > 0 || activities.length > 0;
  const delta = ratings.length > 1 ? ratings[ratings.length - 1]!.rating - ratings[0]!.rating : null;
  // Only what is actually in: a tile appears when there is something behind it.
  const tiles: { k: string; big: string; label: string; sub?: string; tone?: string }[] = [];
  if (ratings.length) tiles.push({ k: "conf", big: `${ratings[ratings.length - 1]!.rating}/10`, label: "Confidence in the goal", sub: delta === null ? "First rating" : delta === 0 ? "No change yet" : `${delta > 0 ? "+" : ""}${delta} since the start`, tone: delta === null ? "" : delta > 0 ? "ok" : delta < 0 ? "warn" : "" });
  if (closed) tiles.push({ k: "exp", big: `${Math.round((c.kept / closed) * 100)}%`, label: "Experiments kept", sub: `${c.kept} of ${closed} closed`, tone: c.kept / closed >= 0.5 ? "ok" : "warn" });
  if (c.open) tiles.push({ k: "open", big: String(c.open), label: "Experiments under way" });
  if (activities.length) tiles.push({ k: "act", big: `${doneActs}/${activities.length}`, label: "Activities done" });
  if (data.rounds) tiles.push({ k: "360", big: String(data.rounds), label: data.rounds === 1 ? "360 round" : "360 rounds" });
  return (
    <div id="progress" className="pg">
      <div className="pg-actions">
        <Link className="btn" href={`/coachees/${coacheeId}/report`}>Progress report</Link>
        {data.rounds ? <Link className="btn ghost" href={`/coachees/${coacheeId}/360`}>360 rounds</Link> : null}
      </div>
      {!hasAny ? (
        <div className="panel ins-empty"><h2>Nothing to show yet</h2>
          <p className="note">Progress fills in by itself as your coachee rates their goal, closes experiments and finishes activities in their app. Until then there is nothing to read here.</p>
          <p className="note">To get it moving, set an activity below or agree an experiment in a session.</p></div>
      ) : null}
      {tiles.length ? <div className="pg-tiles">{tiles.map((x) => <div key={x.k} className={`pg-t ${x.tone ?? ""}`}><b>{x.big}</b><span>{x.label}</span>{x.sub ? <small>{x.sub}</small> : null}</div>)}</div> : null}
      {ratings.length > 1 ? (
        <div className="panel"><h3>Confidence over time</h3>
          <Lines labels={ratings.map((r) => fmt(r.createdAt))} series={[{ name: "Confidence", values: ratings.map((r) => r.rating) }]} max={10} /></div>
      ) : null}
      {c.kept + c.notKept + c.open > 0 ? (
        <div className="panel"><h3>Experiments</h3>
          <div style={{ display: "flex", height: 14, borderRadius: 8, overflow: "hidden", background: "var(--soft)", margin: "8px 0 6px" }} role="img" aria-label={`${c.kept} kept, ${c.notKept} not kept, ${c.open} open`}>
            {c.kept ? <span style={{ flex: c.kept, background: "var(--ok)" }} /> : null}{c.notKept ? <span style={{ flex: c.notKept, background: "var(--warn)" }} /> : null}{c.open ? <span style={{ flex: c.open, background: "var(--line)" }} /> : null}
          </div>
          <p className="note" style={{ margin: 0 }}>{c.kept} kept · {c.notKept} not kept · {c.open} open</p></div>
      ) : null}
      {activities.length ? (
        <div className="panel"><h3>Activities</h3>
          <ul className="clean">{activities.map((a) => (
            <li key={a.id} style={{ margin: "8px 0" }}>
              <strong>{a.def?.title}</strong> <span className={`pill ${a.status === "done" ? "ok" : a.dueOn && a.dueOn < new Date() ? "bad" : ""}`}>{a.status === "done" ? `done ${a.doneAt ? fmt(a.doneAt) : ""}` : a.dueOn ? `due ${fmt(a.dueOn)}` : "set"}</span>
              {a.status === "assigned" ? <form action={removeActivityAction.bind(null, coacheeId, a.id)} style={{ display: "inline" }}> <button className="btn ghost">Remove</button></form> : null}
              {a.reflection ? <div className="note" style={{ whiteSpace: "pre-line" }}>{a.reflection}</div> : null}
            </li>))}</ul></div>
      ) : null}
      <details className="ins-res"><summary><b>Set an activity</b><span className="note">Homework between sessions</span></summary>
        <form action={assignActivityAction.bind(null, coacheeId)} className="row" style={{ padding: 12 }}>
          <select name="activity" aria-label="Activity" style={{ width: 300 }}>{ACTIVITIES.map((a) => <option key={a.id} value={a.id}>{a.title} ({a.minutes} min, {a.focus})</option>)}</select>
          <select name="days" aria-label="Due" defaultValue="7"><option value="3">Due in 3 days</option><option value="7">Due in 7 days</option><option value="14">Due in 14 days</option><option value="0">No due date</option></select>
          <button className="btn">Set for coachee</button>
        </form></details>
      <details className="ins-res"><summary><b>Add a confidence rating</b><span className="note">If you asked in the session</span></summary>
        <form action={coachRateGoalAction.bind(null, coacheeId)} className="row" style={{ padding: 12 }}>
          <select name="rating" aria-label="Rating" defaultValue="5">{Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}</option>)}</select>
          <button className="btn ghost">Add rating</button>
        </form></details>
    </div>
  );
}
