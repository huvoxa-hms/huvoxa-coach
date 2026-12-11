import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { writeUpFeedbackAction } from "@/app/actions/phase2";
import { feedbackForCoach, MIN_RESPONSES } from "@/lib/feedback/service";

export const metadata = { title: "Coachee feedback" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const { actor, name } = await requireCoach();
  const f = await feedbackForCoach(getDb(), getCipher(), actor.userId);
  return (
    <Shell name={name}>
      <div className="hero"><span className="eyebrow">Growth</span><h1>What your coachees say about your sessions</h1>
        <p className="lead" style={{ maxWidth: "58ch" }}>Coachees rate their last session without their name attached. Feedback appears here only once {MIN_RESPONSES} or more coachees have responded, and it is written up as developmental feedback, never as individual answers.</p></div>
      {f.batches.length === 0 ? <div className="panel"><h2>Nothing to show yet</h2><p className="note" style={{ margin: 0 }}>{f.waiting > 0 ? "Some feedback is waiting. It is released as soon as enough coachees have responded, so nobody can be identified." : `When ${MIN_RESPONSES} coachees have rated a session, your first feedback report appears here.`}</p></div> : null}
      {f.batches.map((b, i) => (
        <div className="panel" key={i}><span className="eyebrow">{b.n} coachees · {b.month}</span><h2 style={{ margin: "4px 0 10px" }}>Developmental feedback</h2>
          {b.writeup ? <div className="insight" style={{ marginBottom: 10 }}><div className="ico">✎</div><div style={{ whiteSpace: "pre-line" }}>{b.writeup}</div></div> : b.comments > 0 ? <form action={writeUpFeedbackAction} style={{ marginBottom: 10 }}><p className="note">Written comments are waiting. The AI rewrites them together as developmental feedback (2 credits). Names are removed first, and the original comments are erased afterwards.</p><button className="btn">Write up the comments</button></form> : null}
          {b.lines.map((l, j) => <p key={j} style={{ margin: "0 0 8px" }}>{l}</p>)}
          <div className="grid" style={{ marginTop: 10 }}>{b.dims.map((d) => <div key={d.key} className="card"><div className="note">{d.label}</div><h3 style={{ margin: "4px 0 0" }}>{d.avg.toFixed(1)} <span className="note">/ 5</span></h3></div>)}</div>
        </div>
      ))}
    </Shell>
  );
}
