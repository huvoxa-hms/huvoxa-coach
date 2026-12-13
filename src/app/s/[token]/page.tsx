import { getDb } from "@/lib/db";
import { sponsorSummary } from "@/lib/sponsor/service";
import { getCipher } from "@/lib/security/crypto";
import { Lines, Ring, Segments } from "@/components/charts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Coaching progress", robots: { index: false, follow: false } };
const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Read-only sponsor page. It shows only the parts the coachee approved. Never session content, notes, assessments or names. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = await sponsorSummary(getDb(), getCipher(), token);
  if (!s) return <main className="wrap"><h1>This link is not valid</h1><p className="lead">It may have expired or been switched off. Ask the coach for a new one.</p></main>;
  if (!("goal" in s) && !("sessionsHeld" in s) && !("themes" in s) && !("change" in s)) return <main className="wrap"><h1>Coaching progress</h1><p className="lead">{s.waiting ? "This report is waiting for the coachee to decide what to share. Check again later." : "The coachee has chosen not to share anything at this time."}</p></main>;
  const conf = s.confidence ?? [];
  return (
    <main className="wrap">
      <h1>Coaching progress</h1>
      <p className="lead">Shared by the coachee, part by part. It holds no session content. Valid until {fmt(s.expiresAt)}.</p>
      {(() => {
        const bits: string[] = [];
        if (conf.length > 1) bits.push(`Confidence in the goal moved from ${conf[0]!.rating} to ${conf.at(-1)!.rating} out of 10`);
        if (s.experiments && s.experiments.kept + s.experiments.notKept > 0) bits.push(`${s.experiments.kept} of ${s.experiments.kept + s.experiments.notKept} experiments kept`);
        const better = (s.change ?? []).filter((e) => e.result === "better").length;
        if (s.change && s.change.length) bits.push(`${better} of ${s.change.length} observed changes are better`);
        return bits.length ? <div className="panel"><span className="eyebrow">At a glance</span><p style={{ margin: "6px 0 0", fontSize: 18 }}>{bits.join(". ")}.</p></div> : null;
      })()}
      {s.goal !== undefined || conf.length ? (
        <div className="panel"><h2>Goal</h2>{s.goal ? <p>{s.goal}</p> : <p className="note">No goal recorded yet.</p>}
          {conf.length > 1 ? <><h3>Coachee&apos;s confidence in reaching it (0 to 10)</h3><Lines labels={conf.map((r) => fmt(r.at))} series={[{ name: "Confidence", values: conf.map((r) => r.rating) }]} max={10} /><p className="note">From {conf[0]!.rating} to {conf[conf.length - 1]!.rating}.</p></> : null}
        </div>
      ) : null}
      {s.sessionsHeld !== undefined || s.experiments || s.activities ? (
        <div className="panel"><h2>Activity</h2>
          {s.sessionsHeld !== undefined ? <p>{s.sessionsHeld} sessions held.</p> : null}
          {s.experiments ? <><Segments parts={[{ label: "Kept", value: s.experiments.kept, color: "var(--ok)" }, { label: "Not kept", value: s.experiments.notKept, color: "var(--warn, #c98a2b)" }, { label: "Open", value: s.experiments.open, color: "var(--accent)" }]} /><p className="note">Experiments the coachee chose to try between sessions.</p></> : null}
          {s.activities ? <div style={{ display: "flex", alignItems: "center", gap: 16 }}><Ring value={s.activities.done} total={s.activities.total} label="activities done" /></div> : null}
        </div>
      ) : null}
      {s.change !== undefined ? (
        <div className="panel"><h2>What has changed</h2>
          {s.change.length ? <ul className="clean">{s.change.map((e, n) => <li key={n} style={{ marginBottom: 10 }}><span className={`pill ${e.result === "better" ? "ok" : e.result === "worse" ? "bad" : e.result === "mixed" ? "warn" : ""}`}>{e.result === "same" ? "No change" : e.result[0]!.toUpperCase() + e.result.slice(1)}</span> <small>{e.kind === "behaviour" ? "Observed" : e.kind === "stakeholder" ? "Heard from others" : "Business result"} · {fmt(e.at)}</small><br />{e.note}</li>)}</ul> : <p className="note">Nothing has been approved to share here yet.</p>}
        </div>
      ) : null}
      {s.themes ? <div className="panel"><h2>Coach&apos;s themes</h2><p>{s.themes}</p></div> : null}
    </main>
  );
}
