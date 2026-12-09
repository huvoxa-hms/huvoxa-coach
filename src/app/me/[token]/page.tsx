import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { coacheeHome } from "@/lib/phase2/coachee-app";
import { addNoteAction, deleteNoteAction, shareNoteAction } from "@/app/actions/phase2";

export const metadata = { title: "My coaching", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** The coachee's own page. Built for a phone. Add it to the home screen from the browser menu. */
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const { error } = await searchParams;
  const h = await coacheeHome(getDb(), getCipher(), token);
  if (!h) return <main className="wrap"><h1>This link is not valid any more</h1><p className="lead">Ask your coach for a new one.</p></main>;
  const topics = h.notes.filter((n) => n.kind === "topic");
  const notes = h.notes.filter((n) => n.kind === "note");
  return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      <p className="note">Huvoxa Coach</p>
      <h1>My coaching</h1>
      <p className="lead">With {h.coachName}. Your notes are private unless you send them.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}

      <div className="panel"><h2>My goal</h2>
        {h.goal ? <><p>{h.goal.text}</p><p className="note" style={{ margin: 0 }}>How I will know:<br />{h.goal.behaviour ? <>I will do: {h.goal.behaviour}<br /></> : null}{h.goal.perception ? <>Others will notice: {h.goal.perception}<br /></> : null}{h.goal.impact ? <>It will show in: {h.goal.impact}</> : null}</p></> : <p className="note">Your goal will appear here once you and your coach agree it.</p>}
      </div>

      <div className="panel"><h2>My experiments</h2>
        {h.experiments.length ? <ul className="clean">{h.experiments.map((e, i) => <li key={i}>If {e.trigger}, I will {e.action}.{e.fallback ? <span className="note"> If that is hard: {e.fallback}.</span> : null}</li>)}</ul> : <p className="note">None yet.</p>}
      </div>

      <div className="panel"><h2>Feedback from my sessions</h2>
        {h.feedback.length ? h.feedback.map((f) => <div key={f.session} className="card" style={{ marginBottom: 8 }}><p className="note" style={{ margin: 0 }}>Session {f.session}</p><p style={{ whiteSpace: "pre-line" }}>{f.text}</p></div>) : <p className="note">After each session your coach can share a short summary here.</p>}
      </div>

      <div className="panel"><h2>For my next session</h2>
        <p className="note">Topics and questions you want to cover. Your coach sees these.</p>
        <form action={addNoteAction.bind(null, token)}>
          <input type="hidden" name="kind" value="topic" />
          <label className="f" htmlFor="topic">What do you want to bring?</label>
          <textarea id="topic" name="text" rows={3} />
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Add</button></div>
        </form>
        <ul className="clean" style={{ marginTop: 8 }}>{topics.map((n) => <li key={n.id}>{n.text} <form action={deleteNoteAction.bind(null, token, n.id)} style={{ display: "inline" }}><button className="btn ghost">Remove</button></form></li>)}</ul>
      </div>

      <div className="panel"><h2>My notes</h2>
        <p className="note">An idea, a question, something that happened. Private by default.</p>
        <form action={addNoteAction.bind(null, token)}>
          <input type="hidden" name="kind" value="note" />
          <label className="f" htmlFor="note">Note</label>
          <textarea id="note" name="text" rows={3} />
          <label className="f"><input type="checkbox" name="share" /> Send this to my coach</label>
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Save</button></div>
        </form>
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
    </main>
  );
}
