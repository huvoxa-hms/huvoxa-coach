import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import Shell from "@/components/Shell";
import Recorder from "@/components/Recorder";
import AutoRefresh from "@/components/AutoRefresh";
import { latestJob } from "@/lib/jobs/queue";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { briefings, coachees, consents, debriefs, questions } from "@/lib/db/schema";
import { requireOwnSession } from "@/lib/security/access";
import { getCipher } from "@/lib/security/crypto";
import { loadVault } from "@/lib/privacy/vault";
import { reidentify } from "@/lib/privacy/deidentify";
import SessionConsent from "@/components/SessionConsent";
import { qrArtSvg, qrMatrix } from "@/lib/qr/art";
import { pairingStatus } from "@/lib/phase2/consent-portal";
import { getReview } from "@/lib/pipeline/review";
import { describeMetrics, type CoachMetrics } from "@/lib/pipeline/metrics";
import { getStorage } from "@/lib/pipeline/byo-storage";
import { LAYERS, LAYER_LABEL } from "@/lib/model/layers";
import { deleteAdviceAction, draftRecapAction, draftTipsAction, saveAdviceAction, saveFeedbackAction, usePortalConsentAction } from "@/app/actions/phase2";
import { coachSignals } from "@/lib/signals/service";
import { AskList, RecurringList } from "@/components/SignalList";
import { listEvidence, recentCheckinNotes, liveCommitments } from "@/lib/evidence/service";
import { listAdvice } from "@/lib/phase2/between";
import { getCoacheeFeedback, sharedFromCoachee } from "@/lib/phase2/coachee-app";
import {
  addNameDuringReviewAction, approveAndAnalyseAction, buildBriefingAction, confirmSpeakersAction, finishRecordingAction,
  continueWithoutRecordingAction, startSessionPairingAction, saveNotesAction, retryProcessingAction, setLayerAction, startRecordingAction, withdrawConsentAction,
  saveNotesDebriefAction, dismissMomentAction,
} from "@/app/actions/session";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // transcription and analysis run inside the request in this first version

type Briefing = {
  coacheeLabel: string; currentLayer: keyof typeof LAYER_LABEL; layerReason: string;
  goal: { text: string; behaviour: string | null; perception: string | null; impact: string | null } | null;
  carriedOver: { id: string; kind: string; text: string }[];
  commitments: { trigger: string; action: string; status: string; reported?: string | null }[];
  assessmentHighlights: { assessment: string; scaleName: string; score: number; band: string }[];
  keyQuestions: { id: string; text: string; checkpoint: string }[];
  modelLens?: { model: string; stages: { label: string; purpose: string; prompts: string[] }[] } | null;
  boundaryReminder: string | null;
};

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; i?: string; t?: string }> }) {
  const { id } = await params;
  const { error, i, t } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const s = await requireOwnSession(db, actor, id);
  const [c] = await db.select().from(coachees).where(eq(coachees.id, s.coacheeId)).limit(1);
  const [b] = await db.select().from(briefings).where(eq(briefings.sessionId, id)).limit(1);
  const brief = b?.content as Briefing | undefined;
  const notesSaved = s.status === "notes_only" ? !!(await db.select({ id: debriefs.id }).from(debriefs).where(eq(debriefs.sessionId, id)).limit(1))[0] : false;
  const topics = (await sharedFromCoachee(db, getCipher(), actor, s.coacheeId)).filter((n) => n.kind === "topic").slice(0, 8);

  // Consent state: has the coachee already agreed on their phone, and is a scan in progress?
  const [given] = await db.select({ id: consents.id }).from(consents).where(and(eq(consents.coacheeId, s.coacheeId), eq(consents.kind, "recording"), eq(consents.method, "portal"), isNull(consents.withdrawnAt))).limit(1);
  const onFile = !!given;
  let pair: { svg: string; bits: string; n: number; inviteId: string; link: string; already: boolean } | null = null;
  if (["planned", "briefed"].includes(s.status) && i && t) {
    const link = `${process.env.APP_URL ?? ""}/consent/${t}`;
    const st = await pairingStatus(db, actor, i).catch(() => "waiting" as const);
    const m = qrMatrix(link);
    pair = { svg: qrArtSvg(link, { id: "sq" }), bits: m.bits, n: m.n, inviteId: i, link, already: st === "consented" };
  }

  return (
    <Shell name={name}>
      <p className="note"><Link href={`/coachees/${s.coacheeId}`}>{c?.label}</Link> / Session {s.number}</p>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>Session {s.number}</h1>
        <span className="pill">{s.status.replace("_", " ")}</span>
      </div>
      {(() => {
        const J = ["Prepare", "Consent", "Record", "Review", "Follow up"];
        const at: Record<string, number> = { planned: 0, briefed: 1, consented: 2, recording: 2, processing: 3, awaiting_approval: 3, analysed: 4, closed: 4, notes_only: 4 };
        const eff = s.status === "planned" && pair ? "briefed" : s.status;
        const now = at[eff] ?? 0;
        const NEXT: Record<string, string> = {
          planned: "Build the briefing so you walk in prepared.",
          briefed: "Show your coachee the consent code. Nothing is recorded until they agree on their phone.",
          consented: "Press record when you both are ready.",
          recording: "Recording. Press stop when the session ends.",
          processing: "The transcript is being made. This page updates itself.",
          awaiting_approval: "Check the speakers and names, then approve the analysis.",
          analysed: "Read the debrief, then share feedback and next steps with your coachee.",
          closed: "Done. Your coachee can see what you shared.",
          notes_only: "Not recorded. Add your notes and plan the follow-up.",
        };
        return (
          <div className="panel" style={{ padding: "16px 20px" }}>
            <div className="steps">{J.map((k, i) => <div key={k} className={`step ${i < now ? "done" : i === now ? "now" : ""}`}><i>{i < now ? "✓" : i + 1}</i>{k}</div>)}</div>
            <p className="lead" style={{ margin: "12px 0 0", textAlign: "center" }}><b>Now:</b> {NEXT[eff] ?? ""}</p>
          </div>
        );
      })()}
      {error ? <div className="alert bad" role="alert" style={{ marginTop: 12 }}>{error}</div> : null}

      {topics.length ? <div className="panel"><h2>What the coachee wants to bring</h2><ul className="clean">{topics.map((t) => <li key={t.id}>{t.text}</li>)}</ul></div> : null}
      {brief ? <BriefingPanel sig={await coachSignals(db, getCipher(), actor.userId, s.coacheeId)} coacheeId={s.coacheeId} said={await recentCheckinNotes(db, getCipher(), actor, s.coacheeId)} live={await liveCommitments(db, actor, s.coacheeId)} moved={(await listEvidence(db, getCipher(), actor, s.coacheeId)).slice(0, 3)} sessionId={id} brief={brief} notes={b?.coachNotes ?? ""} locked={!["planned", "briefed"].includes(s.status)} /> : null}

      {s.status === "planned" ? (
        <div className="panel"><span className="eyebrow">Step 1 · Prepare</span><h2>Get ready for this session</h2><p className="lead">One button builds a one-minute prep page from the goal, the last session and what your coachee has done since.</p>
          <form action={buildBriefingAction.bind(null, id)}><button className="btn">Prepare me</button></form></div>
      ) : null}

      {s.status === "briefed" || (s.status === "planned" && pair) ? (
        <div className="panel"><span className="eyebrow">Step 2 · Consent</span><h2>Ask your coachee to scan</h2>
          {pair ? (
            <SessionConsent svg={pair.svg} bits={pair.bits} n={pair.n} inviteId={pair.inviteId} link={pair.link} startSession={usePortalConsentAction.bind(null, id)} startedByCoachee={pair.already} />
          ) : onFile ? (
            <>
              <p className="lead">{c?.label} already agreed to recording on their phone. You can start now. They can withdraw at any time from their own link.</p>
              <div className="row"><form action={usePortalConsentAction.bind(null, id)}><button className="btn">Start the session</button></form></div>
            </>
          ) : (
            <>
              <p className="lead">Nothing is recorded until your coachee agrees on their own phone. They scan a code, read what is recorded and who sees it, and tap agree. This screen then unlocks.</p>
              <form action={startSessionPairingAction.bind(null, id)}><button className="btn">Show the consent code</button></form>
            </>
          )}
          <div className="note" style={{ marginTop: 16 }}>Coachee says no, or cannot scan? <form action={continueWithoutRecordingAction.bind(null, id)} style={{ display: "inline" }}><button className="btn ghost" style={{ padding: "4px 12px" }}>Continue without recording</button></form> You keep your own notes and nothing is kept.</div></div>
      ) : null}

      {s.status === "consented" || s.status === "recording" ? (
        <div className="panel"><h2>Session</h2>
          <Recorder sessionId={id} start={startRecordingAction} finish={finishRecordingAction} />
          <form action={withdrawConsentAction.bind(null, id)} style={{ marginTop: 16 }}><button className="btn danger">Coachee withdraws consent</button></form></div>
      ) : null}

      {s.status === "processing" ? <ProcessingPanel sessionId={id} /> : null}

      {s.status === "awaiting_approval" ? <ReviewPanel sessionId={id} /> : null}
      {s.status === "analysed" || s.status === "closed" || (s.status === "notes_only" && notesSaved) ? <DebriefPanel sessionId={id} coacheeId={s.coacheeId} /> : null}
      {s.status === "notes_only" && !notesSaved ? (
        <div className="panel"><span className="eyebrow">Not recorded</span><h2>After the session: five short boxes</h2>
          <p className="note">Nothing was recorded and no AI is used. Two minutes now keeps the next briefing, the review and the progress view working. Known names are replaced with labels when you save.</p>
          <form action={saveNotesDebriefAction.bind(null, id)} className="stack">
            <label className="f">What did the session cover?<textarea name="covered" rows={3} maxLength={900} required placeholder="e.g. Looked at why she steps in on day two of the close." /></label>
            <label className="f">One moment worth remembering (what they said or did)<textarea name="moment" rows={2} maxLength={900} /></label>
            <label className="f">What worked in how you coached?<textarea name="worked" rows={2} maxLength={900} /></label>
            <label className="f">What would you do differently?<textarea name="improve" rows={2} maxLength={900} /></label>
            <label className="f">What to open with next time<textarea name="open" rows={2} maxLength={400} /></label>
            <details className="ins-add"><summary><span className="btn ghost">+ Add what they agreed to try</span></summary>
              <div className="stack" style={{ marginTop: 10 }}>
                <label className="f">When (the trigger)<input name="trigger" maxLength={200} placeholder="e.g. A number looks wrong on day two" /></label>
                <label className="f">What they will do<input name="action" maxLength={300} placeholder="e.g. Ask one question before touching it" /></label>
                <label className="f">If it is hard (fallback)<input name="fallback" maxLength={200} /></label>
              </div></details>
            <div className="row"><button className="btn">Save and finish</button></div>
          </form></div>
      ) : null}
    </Shell>
  );
}

function BriefingPanel({ live, sig, coacheeId, said, moved, sessionId, brief, notes, locked }: { live: Awaited<ReturnType<typeof liveCommitments>>; sig: { asks: import("@/lib/signals/service").Ask[]; recurring: import("@/lib/signals/service").Recurring[] }; coacheeId: string; said: { outcome: string; at: Date; happened: string; hard: string }[]; moved: { id: string; kind: string; result: string; note: string; source: string | null; observedOn: Date }[]; sessionId: string; brief: Briefing; notes: string; locked: boolean }) {
  return (
    <div className="panel">
      <span className="eyebrow">Step 1 · Prepare (about one minute)</span>
      <h2>Before you start</h2>
      <p className="lead">Read the cards, pick one question, then go to the next step. Everything here comes from the last session and what the coachee has done since.</p>
      <div className="grid">
        <div className="card"><h3>What has moved</h3>{moved.length ? <ul className="clean">{moved.map((m) => <li key={m.id}><span className={`pill ${m.result === "better" ? "ok" : m.result === "worse" ? "bad" : m.result === "mixed" ? "warn" : ""}`}>{m.result === "same" ? "No change" : m.result[0]!.toUpperCase() + m.result.slice(1)}</span> {m.note} <span className="note">({m.source || m.kind}, {m.observedOn.toLocaleDateString("en-GB", { day: "numeric", month: "short" })})</span></li>)}</ul> : <p className="note">Nothing recorded yet. Add what you see under Progress.</p>}{said.length ? <><p className="note" style={{ margin: "10px 0 4px" }}><b>In their words</b></p><ul className="clean">{said.slice(0, 2).map((x, i) => <li key={i}>{x.happened}{x.hard ? <> <span className="note">Hard: {x.hard}</span></> : null} <span className="note">({x.at.toLocaleDateString("en-GB", { day: "numeric", month: "short" })})</span></li>)}</ul></> : null}</div>
        <div className="card"><h3>Goal</h3>{brief.goal ? <><p style={{ margin: "4px 0" }}>{brief.goal.text}</p><p className="note" style={{ margin: 0 }}>Behaviour: {brief.goal.behaviour ?? "not set"}<br />Perception: {brief.goal.perception ?? "not set"}<br />Impact: {brief.goal.impact ?? "not set"}</p></> : <p className="note">No goal set yet.</p>}</div>
        <div className="card"><h3>Commitments</h3>{live.length ? <ul className="clean">{live.map((m) => <li key={m.id}>If {m.trigger}, {m.action} <span className={`pill ${m.status === "kept" ? "ok" : ""}`}>{m.status === "kept" ? "Kept" : m.status === "not_kept" ? "Not kept" : "Open"}</span>{m.latest ? <><br /><span className="note">Latest ({m.latest.at.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}): {m.latest.outcome === "not_yet" ? "not yet" : m.latest.outcome === "hard" ? "tried it, but it was hard" : "tried it"}{m.latest.decidedBy ? `, decision ${m.latest.decidedBy === "me" ? "made by them" : m.latest.decidedBy === "together" ? "made together" : "made by the team"}` : ""}.{m.earlier.length ? ` Before that: ${m.earlier.map((e) => (e.outcome === "not_yet" ? "not yet" : e.outcome === "hard" ? "it was hard" : "tried it") + " (" + e.at.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + ")").join(", ")}.` : ""}</span></> : m.status === "open" ? <><br /><span className="note">No check-in yet.</span></> : null}</li>)}</ul> : <p className="note">None yet.</p>}</div>
        <div className="card"><h3>Carried over from last time</h3>{brief.carriedOver.length ? <ul className="clean">{brief.carriedOver.map((m) => <li key={m.id}>{m.text}</li>)}</ul> : <p className="note">Nothing carried over.</p>}</div>
        <div className="card"><h3>Pick one question</h3><AskList coacheeId={coacheeId} asks={sig.asks.filter((a) => !a.key.startsWith("missed:"))} backTo={`/sessions/${sessionId}`} />
          <details className="ins-res"><summary><b>Standard questions</b></summary><ul className="clean" style={{ padding: "8px 14px" }}>{brief.keyQuestions.map((q) => <li key={q.id}>{q.text} <span className="note">({q.checkpoint})</span></li>)}</ul></details></div>
        <div className="card"><h3>Keeps coming up</h3><RecurringList coacheeId={coacheeId} items={sig.recurring} backTo={`/sessions/${sessionId}`} /></div>
      </div>
      <details className="ins-res" style={{ marginTop: 12 }}><summary><b>More to draw on</b><span className="note">Results, model prompts, journey stage</span></summary>
        <div style={{ padding: 14 }}>
          <p className="note">Where this coachee is in the coaching: <b>{LAYER_LABEL[brief.currentLayer]}</b>. {brief.layerReason}.</p>
          {!locked ? (
            <form action={setLayerAction.bind(null, sessionId)} className="row" style={{ marginBottom: 12 }}>
              <label htmlFor="layer" className="note">Change stage</label>
              <select id="layer" name="layer" defaultValue={brief.currentLayer} style={{ width: 180 }}>{LAYERS.map((l) => <option key={l} value={l}>{LAYER_LABEL[l]}</option>)}</select>
              <button className="btn ghost">Set</button>
            </form>
          ) : null}
          <div className="card"><h3>Assessment highlights</h3>{brief.assessmentHighlights.length ? <ul className="clean">{brief.assessmentHighlights.map((h, i) => <li key={i}>{h.scaleName} {h.score} <span className="note">({h.assessment})</span></li>)}</ul> : <p className="note">No assessment imported.</p>}</div>
          {brief.modelLens ? (
        <div className="card" style={{ marginTop: 12 }}>
          <h3>{brief.modelLens.model} lens</h3>
          {brief.modelLens.stages.length === 0 ? <p className="note">{brief.modelLens.model} has no stage for this layer. Use the questions above.</p> : brief.modelLens.stages.map((st) => (
            <div key={st.label} style={{ marginBottom: 8 }}><b>{st.label}</b> <span className="note">{st.purpose}</span><ul className="clean">{st.prompts.map((p) => <li key={p}>{p}</li>)}</ul></div>
          ))}
        </div>
      ) : null}
        </div>
      </details>
      {brief.boundaryReminder ? <div className="alert" style={{ marginTop: 12 }}><b>Boundary reminder.</b> {brief.boundaryReminder}</div> : null}
      {!locked ? (
        <form action={saveNotesAction.bind(null, sessionId)} style={{ marginTop: 12 }}>
          <label className="f" htmlFor="notes">Your notes</label><textarea id="notes" name="notes" defaultValue={notes} />
          <div className="row" style={{ marginTop: 8 }}><button className="btn ghost">Save notes</button></div>
        </form>
      ) : null}
    </div>
  );
}

async function ProcessingPanel({ sessionId }: { sessionId: string }) {
  const job = await latestJob(getDb(), sessionId);
  const failed = job?.status === "failed";
  return (
    <div className="panel"><h2>Processing</h2>
      {failed ? (
        <>
          <div className="alert bad" role="alert">Processing failed after {job?.attempts} tries: {job?.lastError}</div>
          <p className="note">The audio is deleted automatically within 24 hours either way.</p>
          <form action={retryProcessingAction.bind(null, sessionId)}><button className="btn">Try again</button></form>
        </>
      ) : (
        <>
          <p role="status">{job?.status === "running" ? "Transcribing and removing identifying details. This takes a minute or two." : "Queued. It starts in a moment."} You can leave this page: it keeps going and updates itself.</p>
          <AutoRefresh />
        </>
      )}
    </div>
  );
}

async function ReviewPanel({ sessionId }: { sessionId: string }) {
  const { actor } = await requireCoach();
  const { getTranscriptionProvider } = await import("@/lib/pipeline/transcription");
  const review = await getReview({ db: getDb(), cipher: getCipher(), storage: getStorage(getDb(), getCipher()), transcriber: getTranscriptionProvider() }, actor, sessionId);
  if (!review) return <div className="panel"><p>Nothing to review.</p></div>;
  const mm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
  const unknown = review.segments.filter((x) => x.speaker === "unknown");
  // One question per voice is easier than one per sentence. The sample is already de-identified text.
  const voices = [...new Set(unknown.filter((u) => u.voice !== undefined).map((u) => u.voice!))].sort().map((voice) => ({
    voice, sample: unknown.find((u) => u.voice === voice)!.parts.map((p) => p.text).join("").slice(0, 140),
  }));
  return (
    <div className="panel">
      <h2>Review before it goes to the AI</h2>
      <p className="lead">This is exactly what the AI will receive. {review.replacements} identifying details were replaced. Anything the app is unsure about is highlighted: decide for each one. Automatic redaction is strong but not perfect, so read it through.</p>

      {unknown.length > 0 ? (
        <form action={confirmSpeakersAction.bind(null, sessionId)} className="card" style={{ marginBottom: 12 }}>
          <h3>Who spoke?</h3>
          {voices.length > 0 ? (
            <>
              <p className="note">The app hears {voices.length} voice(s) and cannot tell which is you. Check one line of each, then choose.</p>
              {voices.map((v) => (
                <div key={v.voice} className="row" style={{ margin: "6px 0" }}>
                  <span className="note" style={{ minWidth: 70 }}>Voice {v.voice + 1}</span>
                  <span style={{ flex: 1, minWidth: 200 }}>&ldquo;{v.sample}&rdquo;</span>
                  <select name={`voice_${v.voice}`} aria-label={`Who is voice ${v.voice + 1}`} style={{ width: 130 }}><option value="coach">Coach</option><option value="coachee">Coachee</option></select>
                </div>
              ))}
            </>
          ) : (
            <>
              <p className="note">The app was not sure about {unknown.length} part(s). Confirm each one.</p>
              {unknown.map((u) => (
                <div key={u.index} className="row" style={{ margin: "6px 0" }}>
                  <span className="note" style={{ minWidth: 48 }}>{mm(u.startSec)}</span>
                  <span style={{ flex: 1, minWidth: 200 }}>{u.parts.map((p) => p.text).join("")}</span>
                  <select name={`speaker_${u.index}`} aria-label="Speaker" style={{ width: 130 }}><option value="coach">Coach</option><option value="coachee">Coachee</option></select>
                </div>
              ))}
            </>
          )}
          <button className="btn ghost">Confirm speakers</button>
        </form>
      ) : null}

      <form action={addNameDuringReviewAction.bind(null, sessionId)} className="row card" style={{ marginBottom: 12 }}>
        <span className="note">Missed a name?</span>
        <select name="kind" aria-label="Type" style={{ width: 140 }}><option value="person">Person</option><option value="organisation">Company</option><option value="place">Place</option><option value="role">Job title</option><option value="other">Other</option></select>
        <input name="value" type="text" aria-label="Name to replace" placeholder="Name to replace everywhere" style={{ width: 240 }} />
        <button className="btn ghost">Add and refresh</button>
      </form>

      <form action={approveAndAnalyseAction.bind(null, sessionId)}>
        {review.segments.map((seg) => (
          <p key={seg.index} style={{ margin: "8px 0" }}>
            <span className="note">{mm(seg.startSec)} {seg.speaker === "coach" ? "Coach" : seg.speaker === "coachee" ? "Coachee" : "Speaker"}: </span>
            {seg.parts.map((p, i) => p.flagIndex === undefined ? <span key={i}>{p.text}</span> : (
              <span key={i}><mark>{p.text}</mark>{" "}
                <select name={`flag_${seg.index}_${p.flagIndex}`} defaultValue="" required aria-label={`Decide: ${p.text}`} style={{ width: 150, display: "inline-block" }}>
                  <option value="" disabled>Decide…</option><option value="redact">Hide it</option><option value="safe">It is safe</option>
                </select>
              </span>
            ))}
          </p>
        ))}
        <div className="row" style={{ marginTop: 16 }}><button className="btn">Approve and analyse</button><span className="note">Uses your AI option from Settings.</span></div>
      </form>
    </div>
  );
}

async function TipsEditor({ sessionId, coacheeId }: { sessionId: string; coacheeId: string }) {
  const { actor } = await requireCoach();
  const tips = (await listAdvice(getDb(), getCipher(), actor, coacheeId)).filter((t) => t.kind === "tip" && t.sessionId === sessionId);
  const back = `/sessions/${sessionId}`;
  return (
    <div className="panel"><h3>Tips between sessions</h3>
      <p className="note">The AI drafts up to three short tips from the debrief, tied to the goal and experiments. You edit and approve each one. The coachee sees an approved tip on its release day, and nothing before that.</p>
      <form action={draftTipsAction.bind(null, sessionId)}><button className="btn ghost">{tips.length ? "Draft again" : "Draft tips with AI"}</button></form>
      {tips.map((t) => (
        <div key={t.id} className="card" style={{ marginTop: 8 }}>
          <form action={saveAdviceAction.bind(null, back, t.id)}>
            <textarea name="text" rows={3} aria-label="Tip" defaultValue={t.text} />
            <label className="f"><input type="checkbox" name="approve" defaultChecked={t.approved} /> Approved</label>
            <div className="row"><button className="btn ghost">Save</button><span className="pill">Shows on {t.releaseOn.toISOString().slice(0, 10)}</span><span className="pill">{t.approved ? "Approved" : "Draft"}</span></div>
          </form>
          <form action={deleteAdviceAction.bind(null, back, t.id)}><button className="btn ghost">Delete</button></form>
        </div>
      ))}
    </div>
  );
}

async function FeedbackEditor({ sessionId }: { sessionId: string }) {
  const { actor } = await requireCoach();
  const f = await getCoacheeFeedback(getDb(), getCipher(), actor, sessionId);
  return (
    <div className="panel"><h3>Feedback for the coachee</h3>
      <p className="note">Write a short developmental note in plain language, about their goal and the four layers. The coachee sees it only after you approve it, and never sees your own scores or this analysis.</p>
      <form action={draftRecapAction.bind(null, sessionId)} style={{ marginBottom: 8 }}><button className="btn ghost">Draft a recap with AI</button> <span className="note">From the de-identified debrief. You edit it, and nothing shows until you approve.</span></form>
      <form action={saveFeedbackAction.bind(null, sessionId)}>
        <textarea name="text" rows={5} aria-label="Feedback for the coachee" defaultValue={f?.text ?? ""} />
        <label className="f"><input type="checkbox" name="approve" defaultChecked={f?.approved} /> Approved: show it on the coachee&apos;s page</label>
        <div className="row" style={{ marginTop: 8 }}><button className="btn ghost">Save</button>{f ? <span className="pill">{f.approved ? "Visible to the coachee" : "Draft"}</span> : null}</div>
      </form>
    </div>
  );
}

async function DebriefPanel({ sessionId, coacheeId }: { sessionId: string; coacheeId: string }) {
  const db = getDb();
  const [d] = await db.select().from(debriefs).where(eq(debriefs.sessionId, sessionId)).limit(1);
  if (!d) return <div className="panel"><p>No debrief yet.</p></div>;
  if (d.model === "coach-notes") {
    const cf0 = d.coachFeedback as { went_well: string[]; improve: string[] };
    const mo0 = d.missedOpportunities as { quote: string }[];
    const nx = d.nextFocus as string[];
    const rows: [string, string[]][] = [["Covered", [d.summary]], ["A moment to remember", mo0.map((m) => m.quote)], ["What worked", cf0.went_well], ["Do differently", cf0.improve], ["Open with next time", nx]];
    return <div className="panel"><span className="eyebrow">From your notes</span><h2>Debrief</h2><p className="note">Written by you. Not recorded, no AI.</p>
      <div className="rvw-grid">{rows.filter(([, v]) => v.length).map(([k, v]) => <div key={k} className="rvw-q"><span>{k}</span>{v.map((x, i) => <p key={i}>{x}</p>)}</div>)}</div></div>;
  }
  const vault = await loadVault(db, getCipher(), coacheeId);
  const show = (t: string) => reidentify(t, vault); // real names are put back for you only, never stored
  const qs = await db.select().from(questions);
  const qText = new Map(qs.map((q) => [q.id, q.text]));
  const cov = d.layerCoverage as Record<string, number>;
  const qc = d.questionCoverage as { questionId: string; asked: boolean }[];
  const moAll = d.missedOpportunities as { quote: string; why: string; suggested_question: string; verified: boolean; dismissed?: boolean }[];
  const mo = moAll.map((m, idx) => ({ ...m, idx })).filter((m) => !m.dismissed);
  const gq = d.goalQuality as Record<string, string>;
  const cf = d.coachFeedback as { went_well: string[]; improve: string[] };
  const risk = d.riskFlags as { quote: string; note: string; verified: boolean }[];
  const bf = d.boundaryFlags as { quote: string; note: string; suggested_step?: string }[];
  const metrics = describeMetrics(d.coachMetrics as CoachMetrics);
  const stepText: Record<string, string> = { contract: "Suggested: contract for this with the coachee before going further.", refer: "Suggested: refer to a qualified professional.", supervision: "Suggested: take this to supervision." };
  const next = d.nextFocus as string[];
  const tone = (v: string) => (v === "yes" ? "ok" : v === "partly" ? "warn" : "bad");

  return (
    <>
      {risk.length > 0 ? (
        <div className="alert" role="alert"><h3>Check these moments</h3>
          <p style={{ margin: "4px 0" }}>This may be a wellbeing signal, or something else. Review it using your duty of care and referral steps. The app is not a safety monitor and tells no one. This is shown only to you.</p>
          {risk.map((r, i) => <div key={i} className="quote">{show(r.quote)}{!r.verified ? <span className="note"> (quote not found word for word in the transcript)</span> : null}<br /><span className="note">{show(r.note)}</span></div>)}
        </div>
      ) : null}
      <div className="panel"><h2>Debrief</h2><p>{show(d.summary)}</p><p className="note" style={{ margin: 0 }}><Link href={`/supervision/extracts/${sessionId}`}>Share chosen moments with a supervisor</Link></p></div>
      <div className="panel"><span className="eyebrow">Worth revisiting</span><h2>Moments from this session</h2>
        <p className="note">Each one shows what was said, why it may matter and a question you could try. The quote is checked against the transcript. Treat the reading as a suggestion.</p>
        {mo.length === 0 ? <p className="note">No moments stood out. See what went well below.</p> : mo.slice(0, 3).map((m, i) => (
          <div key={i} className="moment"><div className="quote">{show(m.quote)}{!m.verified ? <span className="note"> (not found word for word in the transcript)</span> : null}</div>
            <p><b>Why it may matter.</b> {show(m.why)}</p><p className="ask"><b>Try next time:</b> <i>{show(m.suggested_question)}</i></p>
            <form action={dismissMomentAction.bind(null, sessionId, m.idx)}><button className="btn ghost sm">Not accurate, remove</button></form></div>
        ))}
        {mo.length > 3 ? <details><summary className="note">{mo.length - 3} more</summary>{mo.slice(3).map((m, i) => <div key={i} className="moment"><div className="quote">{show(m.quote)}</div><p>{show(m.why)} Try: <i>{show(m.suggested_question)}</i></p></div>)}</details> : null}
      </div>
      <div className="panel"><h3>Coach feedback</h3><p className="note" style={{ margin: 0 }}>Went well</p><ul className="clean">{cf.went_well.map((x, i) => <li key={i}>{show(x)}</li>)}</ul><p className="note" style={{ margin: "8px 0 0" }}>To improve</p><ul className="clean">{cf.improve.map((x, i) => <li key={i}>{show(x)}</li>)}</ul></div>
      {bf.length > 0 ? <div className="panel"><h3>Boundary check</h3>{bf.map((x, i) => <div key={i} className="quote">{show(x.quote)}<br /><span className="note">{show(x.note)}</span><br /><b>{stepText[x.suggested_step ?? "contract"]}</b></div>)}<p className="note">The app flags, it does not diagnose.</p></div> : null}
      <details className="ins-res"><summary><b>The detail</b><span className="note">Coverage, goal quality, your questioning</span></summary><div style={{ padding: 14 }}>
      <div className="grid">
        <div className="panel"><h3>Layer coverage</h3>{LAYERS.map((l) => (
          <div key={l} className="row" style={{ flexWrap: "nowrap", margin: "6px 0" }}><span style={{ width: 100 }}>{LAYER_LABEL[l]}</span><div className="bar" style={{ flex: 1 }}><i style={{ width: `${cov[l] ?? 0}%` }} /></div><span style={{ width: 40, textAlign: "right" }}>{cov[l] ?? 0}%</span></div>
        ))}</div>
        <div className="panel"><h3>Questions not to miss</h3><ul className="clean">{qc.map((q) => <li key={q.questionId}><span className={`pill ${q.asked ? "ok" : "bad"}`}>{q.asked ? "Asked" : "Missed"}</span> {qText.get(q.questionId) ?? "Question"}</li>)}</ul></div>
      </div>
      {d.stageCoverage && d.stageCoverage.length ? (
        <div className="panel"><h3>Coaching model: stages covered</h3>
          <ul className="clean">{d.stageCoverage.map((st) => <li key={st.id}><span className={`pill ${tone(st.covered)}`}>{st.covered === "yes" ? "Covered" : st.covered === "partly" ? "Partly" : "Not covered"}</span> {st.label}{st.evidenceQuote && st.verified ? <span className="note"> · &ldquo;{show(st.evidenceQuote)}&rdquo;</span> : null}</li>)}</ul>
          <p className="note" style={{ margin: "8px 0 0" }}>Judged from the transcript by meaning. A stage marked not covered may simply not have been needed in this session.</p>
        </div>
      ) : null}
      <div className="grid">
        <div className="panel"><h3>Goal quality</h3><ul className="clean">{Object.entries(gq).map(([k, v]) => <li key={k}><span className={`pill ${tone(v)}`}>{v}</span> {k.replace(/_/g, " ")}</li>)}</ul></div>
      </div>
      {(d.coachMetrics as CoachMetrics).questions !== undefined ? <div className="panel"><h3>Your questioning</h3><p className="note">Counted from the transcript, not estimated.</p><table className="t"><tbody>{metrics.map((m) => <tr key={m.label}><td>{m.label}</td><td><b>{m.value}</b></td><td className="note">{m.note}</td></tr>)}</tbody></table></div> : null}
      </div></details>
      <FeedbackEditor sessionId={sessionId} />
      <TipsEditor sessionId={sessionId} coacheeId={coacheeId} />
      <div className="panel"><h3>Next session focus</h3><ul className="clean">{next.map((x, i) => <li key={i}>{show(x)}</li>)}</ul><p className="note">Anything missed carries into the next briefing automatically.</p></div>
    </>
  );
}
