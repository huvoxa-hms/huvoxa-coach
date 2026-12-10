import Link from "next/link";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { MAX_EXTRACTS, extractCandidates, listSupervisors } from "@/lib/phase2/supervision";
import { shareExtractsAction } from "@/app/actions/phase2";

export const metadata = { title: "Share moments with a supervisor" };
export const dynamic = "force-dynamic";

const mmss = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(Math.floor(n % 60)).padStart(2, "0")}`;

export default async function Page({ params, searchParams }: { params: Promise<{ sessionId: string }>; searchParams: Promise<{ error?: string }> }) {
  const { sessionId } = await params;
  const { error } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const { session, segments } = await extractCandidates(db, actor, sessionId);
  const sups = (await listSupervisors(db, actor)).filter((s) => s.supervisorId && !s.revokedAt);
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Supervision</span><h1>Share moments from session {session.number}</h1>
        <p className="lead">Pick the few moments you want your supervisor to see. This is the de-identified text, exactly as they would read it: names are already replaced. Nothing you leave unticked is shared. You can withdraw access at any time.</p></div>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {segments.length === 0 ? <div className="panel"><p style={{ margin: 0 }}>There is no de-identified transcript for this session.</p></div> : sups.length === 0 ? <div className="panel"><p style={{ margin: 0 }}>You need a supervisor who has accepted your invitation. <Link href="/supervision">Invite one</Link>.</p></div> : (
        <form action={shareExtractsAction.bind(null, sessionId)}>
          <div className="panel">
            <label className="f" htmlFor="supervisor">Share with</label>
            <select id="supervisor" name="supervisor">{sups.map((s) => <option key={s.id} value={s.id}>{s.email}</option>)}</select>
            <label className="f"><input type="checkbox" name="summary" /> Also include the session summary</label>
          </div>
          <div className="panel"><h2>Choose up to {MAX_EXTRACTS} moments</h2>
            <div className="chat" style={{ maxHeight: 520 }}>
              {segments.map((x) => (
                <label key={x.i} className={`bubble ${x.speaker === "coach" ? "me" : "them"}`} style={{ cursor: "pointer", maxWidth: "92%" }}>
                  <input type="checkbox" name="seg" value={x.i} style={{ marginInlineEnd: 8 }} />{x.text}
                  <small>{x.speaker === "coach" ? "Coach" : x.speaker === "coachee" ? "Coachee" : "Speaker"} · {mmss(x.startSec)}</small>
                </label>
              ))}
            </div>
          </div>
          <div className="panel">
            <label className="f"><input type="checkbox" name="warning" /> I understand that sharing client information risks disclosing something the coachee did not agree to, and I confirm that their consent covers this.</label>
            <div className="row" style={{ marginTop: 12 }}><button className="btn">Share the chosen moments</button><Link className="btn ghost" href={`/sessions/${sessionId}`}>Cancel</Link></div>
          </div>
        </form>
      )}
    </Shell>
  );
}
