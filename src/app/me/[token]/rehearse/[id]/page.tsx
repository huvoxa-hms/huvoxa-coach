import Link from "next/link";
import { getDb } from "@/lib/db";
import { and, desc, eq, ne } from "drizzle-orm";
import { rehearsals } from "@/lib/db/schema";
import { rehearsalForToken } from "@/lib/rehearsal/service";
import RehearsalRoom from "@/components/RehearsalRoom";
import { consentRehearsalAction, declineRehearsalAction, finishRehearsalAction } from "@/app/actions/rehearsal";

export const metadata = { title: "Practice conversation", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ token: string; id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token, id } = await params;
  const { error } = await searchParams;
  const found = await rehearsalForToken(getDb(), token, id).catch(() => null);
  if (!found) return <main className="shell" style={{ maxWidth: 560, margin: "40px auto", padding: 16 }}><div className="panel"><h1>Link not valid</h1><p>Ask your coach for a new link.</p></div></main>;
  const { r } = found;
  const open = r.expiresAt > new Date();
  const [prev] = await getDb().select().from(rehearsals).where(and(eq(rehearsals.coacheeId, r.coacheeId), eq(rehearsals.status, "ended"), ne(rehearsals.id, r.id))).orderBy(desc(rehearsals.endedAt)).limit(1);
  const changed = prev && prev.scenario.trim() !== r.scenario.trim() ? prev.scenario : null;
  return (
    <main className={r.status === "consented" && open ? "studio" : undefined} style={r.status === "consented" && open ? undefined : { maxWidth: 560, margin: "0 auto", padding: "20px 16px 60px" }}>
      <p className={r.status === "consented" && open ? "studio-back" : undefined}><Link href={`/me/${token}/practice`}>← Practice</Link></p>
      {error ? <div className="alert" role="alert">{error}</div> : null}
      {r.status === "offered" && open ? (
        <div className="panel">
          <span className="eyebrow">Practice conversation</span>
          <h1 style={{ marginTop: 4 }}>Practise with {r.personaName}</h1>
          <p>Your coach set up a safe space to rehearse a conversation by voice. {r.personaName} is a made-up person played by an AI.</p>
          <p><b>The situation:</b> {r.scenario}</p>
          {changed ? <div className="note" style={{ padding: "10px 12px", borderRadius: 12, background: "var(--soft)" }}><b>Changed since your last practice.</b> Last time the situation was: {changed}</div> : null}
          <div className="pv-facts" style={{ margin: "12px 0" }}>
            <div><span>Captured</span><b>Text only</b><small>Your voice becomes text. No audio is kept.</small></div>
            <div><span>Who sees it</span><b>You and your coach</b><small>Your coach can read the text of the conversation. The short summary at the end only goes to them if you tick the box.</small></div>
            <div><span>Kept for</span><b>12 months</b><small>Delete it earlier any time in your practice history.</small></div>
          </div>
          <h3>Before you start</h3>
          <ul>
            <li>You talk out loud and the AI answers out loud. About {r.maxMinutes} minutes at most. If you prefer, or the microphone is not available, you can type your replies instead.</li>
            <li>No audio is kept. The conversation is saved as text, encrypted, in your practice history. You and your coach can read it. It is deleted after 12 months, or sooner if you delete it.</li>
            <li>Your voice goes from your phone to OpenAI, outside the UAE, to produce the replies. If you add a PDF to talk through, its pages go to OpenAI too, and we do not keep it. OpenAI&apos;s own terms apply to what it handles.</li>
            <li>Use made-up names. Do not share anything confidential about real people.</li>
            <li>The partner can give short practical feedback, but it is an AI, not a coach. Your coach can go deeper.</li>
            <li>If something serious comes up, stop and talk to your coach.</li>
          </ul>
          <div className="row" style={{ gap: 8 }}>
            <form action={consentRehearsalAction.bind(null, token, id)}><button className="btn">I understand, continue</button></form>
            <form action={declineRehearsalAction.bind(null, token, id)}><button className="btn ghost">No thanks</button></form>
          </div>
        </div>
      ) : r.status === "consented" && open ? (
        <>
          <div className="rh-brief" style={{ margin: "0 0 12px", padding: "12px 14px", borderRadius: 16, background: "rgba(255,255,255,.07)", border: "1px solid rgba(255,255,255,.14)", color: "inherit", fontSize: 14, lineHeight: 1.45 }}>
            <b style={{ display: "block", marginBottom: 4 }}>What you are practising</b>
            <span>{r.scenario}</span>
            {changed ? <span style={{ display: "block", marginTop: 6, opacity: .85 }}><b>Changed since last time.</b> Before: {changed}</span> : null}
            <span style={{ display: "block", marginTop: 8, opacity: .85 }}>Saved as text only, no audio, for 12 months. You and your coach can read it. You can type instead of speaking, and delete it any time in your practice history.</span>
          </div>
          <RehearsalRoom token={token} id={id} persona={r.personaName} mood={r.mood} finish={finishRehearsalAction.bind(null, token, id)} />
          </>
      ) : (
        <div className="panel"><h1>This practice is closed</h1><p>{r.status === "started" ? "It was started and has ended or been interrupted. Ask your coach to set up a new one." : r.status === "ended" ? "You have already done this one." : "It is no longer open. Ask your coach if you would like another."}</p><Link className="btn" href={`/me/${token}`}>Back</Link></div>
      )}
    </main>
  );
}
