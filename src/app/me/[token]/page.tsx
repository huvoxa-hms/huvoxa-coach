import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { coacheeHome } from "@/lib/phase2/coachee-app";
import { addNoteAction, checkInAction, deleteNoteAction, shareNoteAction } from "@/app/actions/phase2";
import InstallHint from "@/components/InstallHint";
import PushToggle from "@/components/PushToggle";
import VoiceRecorder from "@/components/VoiceRecorder";
import Link from "next/link";
import { activitiesForCoachee, ratingsForCoachee } from "@/lib/progress/service";
import { Lines } from "@/components/charts";
import { completeActivityAction, rateGoalAction } from "@/app/actions/phase2";
import { threadForCoachee } from "@/lib/messages/service";
import { sendCoacheeMessageAction } from "@/app/actions/messages";
import { pendingForCoachee } from "@/lib/questionnaires/service";
import { getQuestionnaire } from "@/lib/questionnaires/defs";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return {
    title: "My coaching",
    robots: { index: false, follow: false },
    manifest: `/me/${token}/manifest.webmanifest`,
    icons: { apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "My coaching", statusBarStyle: "black-translucent" as const },
  };
}
export const dynamic = "force-dynamic";

/** The coachee's own page. Built for a phone. Add it to the home screen from the browser menu. */
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; welcome?: string; done?: string }> }) {
  const { token } = await params;
  const { error, welcome, done } = await searchParams;
  const h = await coacheeHome(getDb(), getCipher(), token);
  if (!h) return <main className="wrap"><h1>This link is not valid any more</h1><p className="lead">Ask your coach for a new one.</p></main>;
  const thread = await threadForCoachee(getDb(), getCipher(), token);
  const pendingQs = await pendingForCoachee(getDb(), token);
  const myRatings = await ratingsForCoachee(getDb(), token);
  const myActivities = await activitiesForCoachee(getDb(), token);
  const topics = h.notes.filter((n) => n.kind === "topic");
  const notes = h.notes.filter((n) => n.kind === "note");
  const reflections = h.notes.filter((n) => n.kind === "reflection");
  const tips = h.advice.filter((a) => a.kind === "tip");
  const replyFor = (id: string) => h.advice.find((a) => a.sourceNoteId === id);
  return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      <p className="note">Huvoxa Coach</p>
      <h1>My coaching</h1>
      <p className="lead">With {h.coachName}. Your notes are private unless you send them.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {welcome ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>You are set up. Your consent is saved, and this is your coaching space.</div> : null}
      {done ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Thank you. Your answers are with your coach.</div> : null}
      <InstallHint />
      {pendingQs.length ? (
        <div className="panel"><h2>Please complete before your next session</h2>
          {pendingQs.map((q) => { const d = getQuestionnaire(q.questionnaireId); return d ? <p key={q.id} style={{ margin: "6px 0" }}><Link className="btn" href={`/me/${token}/q/${q.id}`}>{d.name}</Link> <span className="note">about {d.minutes} min</span></p> : null; })}
        </div>
      ) : null}

      <div className="panel" id="messages">
        <h2>Messages with {h.coachName}</h2>
        {thread.length ? <ul className="clean">{thread.map((m) => <li key={m.id} style={{ margin: "8px 0" }}><strong>{m.from === "coach" ? h.coachName : "You"}:</strong> {m.text}</li>)}</ul> : <p className="note">No messages yet. Say hello, or ask something small.</p>}
        <form action={sendCoacheeMessageAction.bind(null, token)}>
          <label className="f" htmlFor="msg">Write a message</label><textarea id="msg" name="text" rows={3} maxLength={2000} required />
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Send</button></div>
        </form>
        <p className="note">Not for emergencies. If you are in crisis, contact local emergency services.</p>
      </div>

      {h.nudges.length ? (
        <div className="panel"><h2>Since your last session</h2>
          {h.nudges.map((n) => (
            <div key={n.id} className="card" style={{ marginBottom: 8 }}>
              <p style={{ margin: "0 0 8px" }}>{n.text}</p>
              {n.kind === "checkin" && n.commitmentId ? (
                <div className="row">
                  <form action={checkInAction.bind(null, token, n.commitmentId, "tried")}><button className="btn">I tried it</button></form>
                  <form action={checkInAction.bind(null, token, n.commitmentId, "hard")}><button className="btn ghost">It was hard</button></form>
                  <form action={checkInAction.bind(null, token, n.commitmentId, "not_yet")}><button className="btn ghost">Not yet</button></form>
                </div>
              ) : <a className="note" href={n.kind === "topic" ? "#next" : "#notes"}>{n.kind === "topic" ? "Add a topic" : "Write a note"}</a>}
            </div>
          ))}
        </div>
      ) : null}

      <div className="panel"><h2>My goal</h2>
        {h.goal ? <><p>{h.goal.text}</p><p className="note" style={{ margin: 0 }}>How I will know:<br />{h.goal.behaviour ? <>I will do: {h.goal.behaviour}<br /></> : null}{h.goal.perception ? <>Others will notice: {h.goal.perception}<br /></> : null}{h.goal.impact ? <>It will show in: {h.goal.impact}</> : null}</p></> : <p className="note">Your goal will appear here once you and your coach agree it.</p>}
      </div>

      <div className="panel" id="goal"><h2>How confident am I?</h2>
        <p className="note">How confident are you that you will reach your goal? 0 is not at all, 10 is certain. Rate it now and again every week or two.</p>
        {myRatings.length > 1 ? <Lines labels={myRatings.map((r) => r.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" }))} series={[{ name: "Confidence", values: myRatings.map((r) => r.rating) }]} max={10} /> : null}
        <form action={rateGoalAction.bind(null, token)} className="row">
          <select name="rating" aria-label="Confidence from 0 to 10" defaultValue={String(myRatings.at(-1)?.rating ?? 5)}>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}</option>)}</select>
          <button className="btn">Save</button>
        </form>
      </div>

      {myActivities.length ? (
        <div className="panel" id="activities"><h2>Activities from my coach</h2>
          {myActivities.map((a) => (
            <div key={a.id} className="card" style={{ marginBottom: 8 }}>
              <strong>{a.def!.title}</strong> <span className="note">about {a.def!.minutes} min{a.dueOn ? `, due ${a.dueOn.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}</span>
              <p style={{ margin: "6px 0" }}>{a.def!.instructions}</p>
              {a.status === "done" ? <span className="pill ok">Done</span> : (
                <form action={completeActivityAction.bind(null, token, a.id)}>
                  <label className="f" htmlFor={`r-${a.id}`}>{a.def!.reflect}</label>
                  <textarea id={`r-${a.id}`} name="reflection" rows={3} />
                  <div className="row" style={{ marginTop: 6 }}><button className="btn">Mark done and send to my coach</button></div>
                </form>
              )}
            </div>
          ))}
        </div>
      ) : null}

      <div className="panel"><h2>My experiments</h2>
        {h.experiments.length ? <ul className="clean">{h.experiments.map((e, i) => <li key={i}>If {e.trigger}, I will {e.action}.{e.lastCheckin ? <span className="pill"> {e.lastCheckin === "not_yet" ? "not yet" : e.lastCheckin}</span> : null}{e.fallback ? <span className="note"> If that is hard: {e.fallback}.</span> : null}</li>)}</ul> : <p className="note">None yet.</p>}
      </div>

      <div className="panel"><h2>Feedback from my sessions</h2>
        {h.feedback.length ? h.feedback.map((f) => <div key={f.session} className="card" style={{ marginBottom: 8 }}><p className="note" style={{ margin: 0 }}>Session {f.session}</p><p style={{ whiteSpace: "pre-line" }}>{f.text}</p></div>) : <p className="note">After each session your coach can share a short summary here.</p>}
      </div>

      {tips.length ? (
        <div className="panel"><h2>Tips from {h.coachName}</h2>
          {tips.map((t) => <div key={t.id} className="card" style={{ marginBottom: 8 }}><p style={{ margin: 0, whiteSpace: "pre-line" }}>{t.text}</p></div>)}
        </div>
      ) : null}

      <div className="panel" id="reflect"><h2>Reflect on a meeting</h2>
        <p className="note">Right after a meeting, say or write how it went and what you did. Your coach sees this and can reply. Describe your own approach. Please do not record the meeting or other people.</p>
        <form action={addNoteAction.bind(null, token)}>
          <input type="hidden" name="kind" value="reflection" />
          <label className="f" htmlFor="reflection">What happened, and what did you do?</label>
          <textarea id="reflection" name="text" rows={3} />
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Send to my coach</button></div>
        </form>
        <VoiceRecorder token={token} kind="reflection" label="Record a spoken reflection" />
        {reflections.map((n) => {
          const r = replyFor(n.id);
          return (
            <div key={n.id} className="card" style={{ marginTop: 8 }}>
              <p style={{ margin: 0, whiteSpace: "pre-line" }}>{n.text}</p>
              {r ? <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--line)" }}><p className="note" style={{ margin: 0 }}>Reply from {h.coachName}</p><p style={{ margin: 0, whiteSpace: "pre-line" }}>{r.text}</p></div> : <span className="pill">Sent to coach</span>}
            </div>
          );
        })}
      </div>

      <div className="panel" id="next"><h2>For my next session</h2>
        <p className="note">Topics and questions you want to cover. Your coach sees these.</p>
        <form action={addNoteAction.bind(null, token)}>
          <input type="hidden" name="kind" value="topic" />
          <label className="f" htmlFor="topic">What do you want to bring?</label>
          <textarea id="topic" name="text" rows={3} />
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Add</button></div>
        </form>
        <ul className="clean" style={{ marginTop: 8 }}>{topics.map((n) => <li key={n.id}>{n.text} <form action={deleteNoteAction.bind(null, token, n.id)} style={{ display: "inline" }}><button className="btn ghost">Remove</button></form></li>)}</ul>
      </div>

      <div className="panel" id="notes"><h2>My notes</h2>
        <p className="note">An idea, a question, something that happened. Private by default.</p>
        <form action={addNoteAction.bind(null, token)}>
          <input type="hidden" name="kind" value="note" />
          <label className="f" htmlFor="note">Note</label>
          <textarea id="note" name="text" rows={3} />
          <label className="f"><input type="checkbox" name="share" /> Send this to my coach</label>
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Save</button></div>
        </form>
        <VoiceRecorder token={token} kind="note" label="Record a voice note" />
        {notes.map((n) => (
          <div key={n.id} className="card" style={{ marginTop: 8 }}>
            <p style={{ margin: 0, whiteSpace: "pre-line" }}>{n.text}</p>
            <div className="row" style={{ marginTop: 6 }}>
              <span className="pill">{n.shared ? "Sent to coach" : "Private"}</span>
              {n.shared ? null : <form action={shareNoteAction.bind(null, token, n.id)}><button className="btn ghost">Send to coach</button></form>}
              <form action={deleteNoteAction.bind(null, token, n.id)}><button className="btn ghost">Delete</button></form>
            </div>
          </div>
        ))}
      </div>
      <p className="note">Your coach cannot see private notes. You can ask your coach to delete everything about you at any time.</p>
      <PushToggle token={token} publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
    </main>
  );
}