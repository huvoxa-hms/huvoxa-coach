import { addExperimentAction, experimentStatusAction } from "@/app/actions/evidence";
import type { Review } from "@/lib/review/service";
import type { EvidenceRow } from "@/lib/evidence/service";

const LBL: Record<string, string> = { recording: "Recording", ai_use: "AI analysis", supervisor_share: "Supervisor sharing", voice_profile: "Voice profile" };
const ST: Record<string, { t: string; c: string }> = { done: { t: "Kept", c: "ok" }, kept: { t: "Kept", c: "ok" }, not_kept: { t: "Not kept", c: "warn" }, open: { t: "Open", c: "" } };
const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** The review: four plain questions answered from what was recorded, then exactly what a sponsor would see. */
export function ReviewPanel({ coacheeId, review, evidence, goal }: { coacheeId: string; review: Review; evidence: EvidenceRow[]; goal: string | null }) {
  const approved = evidence.filter((e) => e.shareable);
  const obs = evidence.slice(0, 4);
  const kept = review.agreed.filter((a) => a.status === "kept" || a.status === "done").length;
  return (
    <div className="rvw">
      <div className="panel">
        <div className="ce-h"><h2 style={{ margin: 0 }}>Review so far</h2><span className="pill">{review.sessionsDone} {review.sessionsDone === 1 ? "session" : "sessions"} held</span></div>
        <p className="note" style={{ margin: "4px 0 12px" }}>{review.sessionsDone >= 6 ? "You are past six sessions. Use this page to look back and decide what the next block is for." : `A natural review point is after six sessions. This page fills in as you go.`}</p>
        <div className="rvw-grid">
          <div className="rvw-q"><span>1 · What was agreed</span>
            {review.agreed.length ? <ul>{review.agreed.slice(0, 5).map((a, n) => <li key={n}><span className={`pill ${ST[a.status]?.c ?? ""}`}>{ST[a.status]?.t ?? a.status}</span> {a.action}
              <span className="rvw-act">{a.status === "open" ? <><form action={experimentStatusAction.bind(null, coacheeId, a.id, "kept")}><button className="btn ghost sm">Mark kept</button></form><form action={experimentStatusAction.bind(null, coacheeId, a.id, "not_kept")}><button className="btn ghost sm">Not kept</button></form></> : <form action={experimentStatusAction.bind(null, coacheeId, a.id, "open")}><button className="btn ghost sm">Reopen</button></form>}</span></li>)}</ul> : <p className="note">No agreed actions recorded yet.</p>}
            <details className="ins-add"><summary><span className="btn ghost sm">+ Agree an experiment</span></summary>
              <form action={addExperimentAction.bind(null, coacheeId)} className="stack" style={{ marginTop: 8 }}>
                <label className="f">When this happens<input name="trigger" required maxLength={200} placeholder="e.g. A number looks wrong on day two" /></label>
                <label className="f">I will<input name="action" required maxLength={300} placeholder="e.g. Ask one question before touching it" /></label>
                <label className="f">If it is hard<input name="fallback" maxLength={200} /></label>
                <div className="row"><button className="btn">Add</button></div>
              </form></details>
            {review.agreed.length ? <small>{kept} of {review.agreed.length} kept</small> : null}</div>
          <div className="rvw-q"><span>2 · What was tried</span>
            {review.tried.tried + review.tried.hard + review.tried.notYet ? <ul><li><b>{review.tried.tried}</b> check-ins: tried it</li><li><b>{review.tried.hard}</b>: found it hard</li><li><b>{review.tried.notYet}</b>: not yet</li></ul> : <p className="note">No experiment check-ins yet.</p>}</div>
          <div className="rvw-q"><span>3 · What was observed</span>
            {obs.length ? <ul>{obs.map((e) => <li key={e.id}><span className={`pill ${e.result === "better" ? "ok" : e.result === "worse" ? "bad" : e.result === "mixed" ? "warn" : ""}`}>{e.result === "same" ? "No change" : e.result[0]!.toUpperCase() + e.result.slice(1)}</span> {e.note}</li>)}</ul> : <p className="note">Nothing recorded under Progress yet.</p>}</div>
          <div className="rvw-q"><span>4 · What is still unclear</span>
            {review.unclear.length || !goal ? <ul>{!goal ? <li>No goal agreed yet.</li> : null}{review.unclear.slice(0, 4).map((u, n) => <li key={n}>{u}</li>)}</ul> : <p className="note">Nothing flagged as missed or open.</p>}</div>
        </div>
      </div>
      <div className="panel">
        <div className="ce-h"><h3 style={{ margin: 0 }}>What a sponsor would see</h3><span className="pill">{approved.length} approved</span></div>
        <p className="note" style={{ margin: "4px 0 10px" }}>Only the entries you approved under Progress. No session content, scores or private notes.</p>
        {goal ? <p style={{ margin: "0 0 8px" }}><b>Goal:</b> {goal}</p> : null}
        {approved.length ? <ul className="ce-list">{approved.map((e) => <li key={e.id}><div className="ce-meta"><span className={`pill ${e.result === "better" ? "ok" : e.result === "worse" ? "bad" : e.result === "mixed" ? "warn" : ""}`}>{e.result === "same" ? "No change" : e.result[0]!.toUpperCase() + e.result.slice(1)}</span><small>{fmt(e.observedOn)}{e.source ? ` · ${e.source}` : ""}</small></div><p>{e.note}</p></li>)}</ul> : <p className="note">Nothing approved yet. Approve entries under "Progress" and they appear here.</p>}
      </div>
    </div>
  );
}

/** Plain statement of who sees what, with the facts that are live for this coachee. */
export function PrivacyPanel({ review }: { review: Review }) {
  const rows: [string, string][] = [
    ["Only you", "Your session notes, the transcript, the AI debrief, your scores and everything you record under Progress until you approve it."],
    ["The coachee", "What you choose to share: approved feedback, resources, letters and milestones. Never your notes or coach scores."],
    ["A sponsor", "Only Progress entries you approve one by one. Nothing is shared by default."],
    ["A supervisor", "Only what you explicitly share, with the coachee's consent for supervision."],
  ];
  return (
    <div className="panel pv">
      <h3 style={{ margin: 0 }}>Who sees what</h3>
      <div className="pv-rows">{rows.map(([w, t]) => <div key={w}><b>{w}</b><span>{t}</span></div>)}</div>
      <div className="pv-facts">
        <div><span>Audio</span><b>{review.audioHeld === 0 ? "None held" : `${review.audioHeld} file${review.audioHeld > 1 ? "s" : ""} awaiting deletion`}</b><small>Deleted straight after transcription.</small></div>
        <div><span>Names in transcripts</span><b>Replaced</b><small>With labels before analysis. The key stays with you.</small></div>
        <div><span>Consent on file</span><b>{review.consent.length ? review.consent.map((c) => `${LBL[c.kind] ?? c.kind}${c.granted ? "" : " (withdrawn)"}`).join(", ") : "None yet"}</b><small>Ask before every recording.</small></div>
        <div><span>Removal</span><b>On request</b><small>Everything held about a coachee is deleted in one step.</small></div>
      </div>
    </div>
  );
}
