import Link from "next/link";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { myPractices, standingStatus, MOODS } from "@/lib/rehearsal/service";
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
    <main style={{ maxWidth: 560, margin: "0 auto", padding: "20px 16px 60px" }}>
      <p><Link href={`/me/${token}`}>← My coaching</Link></p>
      {error ? <div className="alert" role="alert">{error}</div> : null}
      <span className="eyebrow">Practice</span>
      <h1 style={{ marginTop: 4 }}>Practise a conversation</h1>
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
        <div className="panel">
          <p style={{ marginTop: 0 }}><b>{st.remaining} of {st.weekly}</b> practices left this week · {st.minutes} minutes each</p>
          <div style={{ display: "grid", gap: 10 }}>
            {st.scenarios.map((sc) => (
              <form key={sc.id} action={startStandingAction.bind(null, token, sc.id)} className="panel" style={{ margin: 0 }}>
                <b>{sc.personaName}</b> <span className="pill">{mood(sc.mood)}</span>
                <p className="note" style={{ margin: "6px 0 10px" }}>{sc.scenario}</p>
                <button className="btn" disabled={st.remaining <= 0}>Practise with {sc.personaName}</button>
              </form>
            ))}
          </div>
        </div>
      )}
      {past.length ? (
        <div className="panel" style={{ marginTop: 16 }}>
          <h2>My practice history</h2>
          {past.map((p) => (
            <details key={p.id} style={{ margin: "8px 0" }}>
              <summary>{p.personaName} · {p.at.toLocaleDateString("en-GB")} · {Math.max(1, Math.round(p.seconds / 60))} min</summary>
              {p.transcript ? (
                <>
                  <div style={{ margin: "8px 0" }}>{p.transcript.map((t, i) => <p key={i} style={{ margin: "4px 0" }}><b>{t.who === "me" ? "Me" : p.personaName}:</b> {t.text}</p>)}</div>
                  <p className="note">Kept until {p.retainUntil?.toLocaleDateString("en-GB")}.</p>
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
