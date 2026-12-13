import Link from "next/link";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { myPractices, standingStatus, MOODS, OPEN_SCENARIO_ID } from "@/lib/rehearsal/service";
import { consentStandingAction, deleteMyTranscriptAction, startStandingAction, withdrawStandingAction } from "@/app/actions/rehearsal";

export const metadata = { title: "Practice", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const { error } = await searchParams;
  const st = await standingStatus(getDb(), token).catch(() => null);
  if (!st) return <main style={{ maxWidth: 560, margin: "40px auto", padding: 16 }}><div className="panel"><h1>Link not valid</h1><p>Ask your coach for a new link.</p></div></main>;
  const past = await myPractices(getDb(), getCipher(), token);
  const mood = (k: string) => MOODS.find(([m]) => m === k)?.[1] ?? k;
  return (
    <main className="pr">
      <p><Link href={`/me/${token}`}>← My coaching</Link></p>
      {error ? <div className="alert" role="alert">{error}</div> : null}
      <header className="pr-hero">
        <span className="pr-eyebrow">Practice studio</span>
        <h1>Think it through out loud</h1>
        <p>Talk with an AI practice partner about your own ideas, presentations and conversations, and get feedback, advice and clear next steps as you go.</p>
      </header>
      {!st.enabled ? <div className="panel"><p>Your coach has not switched practice on. Ask them if you would like it.</p></div> : !st.consented ? (
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>Before you start</h3>
          <ul>
            <li>You talk out loud with a made-up person played by an AI. Up to {st.minutes} minutes each time, {st.weekly} times a week.</li>
            <li>No audio is kept. The conversation is saved as text, encrypted. You and your coach can read it.</li>
            <li>It is deleted after 12 months, or sooner if you delete it here. Your coach can also delete it.</li>
            <li>The text may be used, with names removed automatically, to help your coach support your development.</li>
            <li>Your voice goes from your phone to OpenAI, outside the UAE, to produce the replies. If you add a PDF to talk through, its pages go to OpenAI too. We do not keep the PDF.</li>
            <li>Use made-up names. Do not share confidential details about real people.</li>
            <li>The partner can give short practical feedback. It is an AI, not a coach or a therapist. If something serious comes up, talk to your coach.</li>
          </ul>
          <form action={consentStandingAction.bind(null, token)}><button className="btn">I understand and agree</button></form>
        </div>
      ) : (
        <>
          <p className="pr-count"><b>{st.remaining} of {st.weekly}</b> practices left this week · up to {st.minutes} minutes each</p>
          <form action={startStandingAction.bind(null, token, OPEN_SCENARIO_ID)} className="pr-open">
            <div>
              <span className="pr-eyebrow">Open session</span>
              <h2>Work on what matters to you</h2>
              <p>Bring any idea, topic, presentation or situation. Tell Sam what you want: to be heard back, to have your work critiqued, feedback on an idea, advice, or a rehearsal of a real conversation. Add a PDF and Sam will work through it with you.</p>
              <ul className="pr-chips"><li>Mirror what I say</li><li>Critique my presentation</li><li>Feedback on an idea</li><li>Advice and suggestions</li><li>Rehearse a conversation</li></ul>
            </div>
            <button className="btn pr-go" disabled={st.remaining <= 0}>Start an open session</button>
          </form>
          {st.scenarios.length ? (
            <>
              <h2 className="pr-h2">From your coach</h2>
              <div className="pr-grid">
                {st.scenarios.map((sc) => (
                  <form key={sc.id} action={startStandingAction.bind(null, token, sc.id)} className="pr-card">
                    <div><b>{sc.personaName}</b> <span className="pill">{mood(sc.mood)}</span></div>
                    <p>{sc.scenario}</p>
                    <button className="btn ghost" disabled={st.remaining <= 0}>Rehearse with {sc.personaName}</button>
                  </form>
                ))}
              </div>
            </>
          ) : null}
        </>
      )}
      {past.length ? (
        <div className="panel" style={{ marginTop: 16 }}>
          <h2>My practice history</h2>
          {past.map((p) => (
            <details key={p.id} style={{ margin: "8px 0" }}>
              <summary>{p.personaName} · {p.at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · {Math.max(1, Math.round(p.seconds / 60))} min</summary>
              {p.transcript ? (
                <>
                  <div style={{ margin: "8px 0" }}>{p.transcript.map((t, i) => <p key={i} style={{ margin: "4px 0" }}><b>{t.who === "me" ? "Me" : p.personaName}:</b> {t.text}</p>)}</div>
                  <p className="note">Kept until {p.retainUntil?.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.</p>
                  <form action={deleteMyTranscriptAction.bind(null, token, p.id)}><button className="btn ghost">Delete this transcript</button></form>
                </>
              ) : <p className="note">No transcript kept.</p>}
            </details>
          ))}
        </div>
      ) : null}
      {st.consented ? (
        <div className="panel" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>Change your mind?</h3>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <form action={withdrawStandingAction.bind(null, token, false)}><button className="btn ghost">Stop practising</button></form>
            <form action={withdrawStandingAction.bind(null, token, true)}><button className="btn ghost">Stop and delete all my transcripts</button></form>
          </div>
        </div>
      ) : null}
    </main>
  );
}
