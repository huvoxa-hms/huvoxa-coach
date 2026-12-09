import { getDb } from "@/lib/db";
import { markInviteOpened, portalState } from "@/lib/phase2/consent-portal";
import { openMyAppAction, submitConsentAction, withdrawConsentPortalAction } from "@/app/actions/phase2";

export const metadata = { title: "Your consent", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Public page for the coachee. No account. The link is the only credential and shows nothing that identifies them. */
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; done?: string; withdrawn?: string }> }) {
  const { token } = await params;
  const { error, done, withdrawn } = await searchParams;
  const st = await portalState(getDb(), token);
  if (st) await markInviteOpened(getDb(), token);
  if (!st) return <main className="wrap"><h1>This link has expired</h1><p className="lead">Ask your coach to send you a new one.</p></main>;
  const given = st.recording && st.aiUse;
  return (
    <main className="wrap" style={{ maxWidth: 680 }}>
      <p className="note">Huvoxa Coach</p>
      <h1>Your coaching consent</h1>
      <p className="lead">Your coach, {st.coachName}, asks for your consent. You choose, and you can change your mind at any time using this same link.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {done ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Thank you. Your choice is saved.</div> : null}
      {withdrawn ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Your consent is withdrawn. Nothing will be recorded.</div> : null}

      <div className="panel"><h2>What you agree to</h2><div style={{ whiteSpace: "pre-line" }}>{st.text}</div></div>

      {!given ? (
        <form action={submitConsentAction.bind(null, token)} className="panel">
          <label className="f"><input type="checkbox" name="agree" /> I have read this and I agree to recording and AI use as described.</label>
          <label className="f"><input type="checkbox" name="supervisor" value="no" /> I do <b>not</b> want de-identified material from my sessions discussed with my coach&apos;s supervisor.</label>
          <div className="row" style={{ marginTop: 12 }}><button className="btn">Give consent</button></div>
        </form>
      ) : (
        <div className="panel"><h2>Your current choice</h2>
          <p>You have given consent for recording and AI use. Supervision sharing: <b>{st.supervisorShare ? "allowed" : "not allowed"}</b>.</p>
        </div>
      )}

      {given ? (
        <div className="panel"><h2>Your coaching app</h2>
          <p className="note">Your goal, your experiments and your notes, between sessions. It opens in your browser and you can add it to your home screen.</p>
          <form action={openMyAppAction.bind(null, token)}><button className="btn">Open my coaching app</button></form>
        </div>
      ) : null}

      {given || st.deletionRequested ? (
        <form action={withdrawConsentPortalAction.bind(null, token)} className="panel">
          <h2>Change your mind</h2>
          <p className="note">Withdrawing stops recording straight away. You can also ask your coach to delete everything held about you.</p>
          <label className="f"><input type="checkbox" name="delete" /> Also ask for everything about me to be deleted.</label>
          <div className="row" style={{ marginTop: 12 }}><button className="btn danger">Withdraw consent</button></div>
          {st.deletionRequested ? <p className="note">A deletion request has been sent to your coach.</p> : null}
        </form>
      ) : null}
    </main>
  );
}
