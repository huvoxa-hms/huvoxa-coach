import { expState } from "@/lib/phase2/coachee-app";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { coacheeHome, openAccess } from "@/lib/phase2/coachee-app";
import { ratingsForCoachee, activitiesForCoachee } from "@/lib/progress/service";
import { milestonesFor } from "@/lib/phase2/milestones";
import { lettersForCoachee } from "@/lib/phase2/letters";
import { greetingName } from "@/lib/rehearsal/service";
import PrintButton from "@/components/PrintButton";

export const metadata = { title: "My progress report", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** A printable journey report. The browser's Save as PDF turns it into a keepsake. Private notes and reports are never included. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = getDb();
  const h = await coacheeHome(db, getCipher(), token);
  const o = await openAccess(db, token);
  if (!h || !o) return <main className="wrap"><h1>This link is not valid any more</h1></main>;
  const ratings = await ratingsForCoachee(db, token);
  const acts = (await activitiesForCoachee(db, token)).filter((a) => a.status === "done");
  const miles = (await milestonesFor(db, o.coachee.id)).filter((m) => m.at);
  const letters = await lettersForCoachee(db, getCipher(), token);
  const name = o.coachee.preferredName || greetingName(o.coachee.label) || "Your journey";
  const kept = h.experiments.filter((e) => expState(e.status).label === "Kept").length;
  const W = 520, H = 120;
  const pts = ratings.map((r, i) => `${ratings.length < 2 ? W / 2 : (i / (ratings.length - 1)) * (W - 20) + 10},${H - 10 - (r.rating / 10) * (H - 20)}`).join(" ");
  const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <main className="rp">
      <div className="no-print rp-bar"><PrintButton /><span className="note">Choose &ldquo;Save as PDF&rdquo; in the print window.</span></div>
      <section className="rp-cover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {h.brand.logo ? <img src={h.brand.logo} alt="" style={{ maxHeight: 60, maxWidth: 200 }} /> : <img src="/brand/huvoxa-logo.png" alt="huvoxa" style={{ height: 40 }} />}
        <span className="rp-k">PROGRESS REPORT</span>
        <h1>{name}</h1>
        <p>A record of your coaching journey with {h.coachName}</p>
        <p className="rp-d">{fmt(new Date())}</p>
      </section>
      <section><h2>Where you are heading</h2>{h.goal ? <><p className="rp-big">{h.goal.text}</p><p>{h.goal.behaviour ? <>I will do: {h.goal.behaviour}<br /></> : null}{h.goal.perception ? <>Others will notice: {h.goal.perception}<br /></> : null}{h.goal.impact ? <>The impact: {h.goal.impact}</> : null}</p></> : <p>Your goal will appear here once it is set.</p>}</section>
      <section><h2>Your confidence over time</h2>
        {ratings.length ? <><svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Confidence ratings"><line x1="10" y1={H - 10} x2={W - 10} y2={H - 10} stroke="#ccc" /><polyline points={pts} fill="none" stroke="#0b1f3a" strokeWidth="3" />{ratings.map((r, i) => { const [x, y] = pts.split(" ")[i]!.split(","); return <circle key={i} cx={x} cy={y} r="4" fill="#b8923a" />; })}</svg>
          <p>From {ratings[0]!.rating} to {ratings.at(-1)!.rating} out of 10 across {ratings.length} rating{ratings.length === 1 ? "" : "s"}.</p></> : <p>No ratings yet.</p>}</section>
      <section><h2>What you tried</h2><p>{h.experiments.length} experiment{h.experiments.length === 1 ? "" : "s"}, {kept} kept.</p>
        <ul>{h.experiments.map((e, i) => <li key={i}>If {e.trigger}, I will {e.action}. <i>{expState(e.status).label}</i></li>)}</ul></section>
      {acts.length ? <section><h2>Activities completed</h2><ul>{acts.map((a) => <li key={a.id}>{a.def!.title}</li>)}</ul></section> : null}
      <section><h2>Milestones</h2>{miles.length ? <ul>{miles.map((m) => <li key={m.key}><b>{m.title}</b> <i>{fmt(m.at!)}</i></li>)}</ul> : <p>Your first milestones are on their way.</p>}</section>
      {letters.closing ? <section className="rp-letter"><h2>A note from {h.coachName}</h2><p>{letters.closing}</p></section> : null}
      <footer className="rp-foot">Prepared for {name} · coaching with {h.coachName}{h.brand.logo ? " · Powered by huvoxa" : ""}</footer>
    </main>
  );
}
