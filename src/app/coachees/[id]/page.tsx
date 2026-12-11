import { threadForCoach } from "@/lib/messages/service";
import Chat from "@/components/Chat";
import { requestStatus } from "@/lib/phase2/data-request";
import { approveDataRequestAction, markDataRequestAction, shareResultAction } from "@/app/actions/phase2";
import { sponsorStatus, SECTIONS } from "@/lib/sponsor/service";
import { ZONES } from "@/lib/schedule/service";
import { contactsConfigured, getContacts } from "@/lib/contacts/store";
import { removeContactAction, saveContactAction, sendCoachMessageAction } from "@/app/actions/messages";
import Link from "next/link";
import ResultsSummary from "@/components/ResultsSummary";
import { listPlans, loadWalkthrough } from "@/lib/walkthrough/service";
import { and, desc, eq, inArray } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachProfiles, assessmentResults, goals, sessions, questionnaireResponses, resourceAudience, resources } from "@/lib/db/schema";
import { signalsForCoach } from "@/lib/watch/signals";
import { latestInsight } from "@/lib/watch/advice";
import { reviewCoacheeAction, findResourcesAction, decideSuggestionAction, dismissInsightAction } from "@/app/actions/watch";
import { requireOwnCoachee } from "@/lib/security/access";
import { getCipher } from "@/lib/security/crypto";
import { loadVault } from "@/lib/privacy/vault";
import { JOB_LEVELS } from "@/lib/model/job-levels";
import { listAssessments } from "@/lib/assessments/registry";
import { listCustom, resolveAssessment } from "@/lib/library/assessments";
import ProgressPanel from "@/components/ProgressPanel";
import { activitiesForCoach, listGoalRatings } from "@/lib/progress/service";
import { listRounds } from "@/lib/hds360/service";
import { commitments as commitmentsTable } from "@/lib/db/schema";
import { journeyFor, syncMilestones, PlanDraft } from "@/lib/plan/service";
import { acceptPlanAction, buildPlanAction, discardPlanAction } from "@/app/actions/plan";
import { Lines, Ring } from "@/components/charts";
import Avatar from "@/components/Avatar";
import { photoOf } from "@/lib/photo/service";
import InsightsHub from "@/components/InsightsHub";
import QuestionnairePanel from "@/components/QuestionnairePanel";
import { listForCoach } from "@/lib/questionnaires/service";
import { setBillableAction, saveInvoiceToAction } from "@/app/actions/billings";
import { getInvoiceTo } from "@/lib/billings/service";
import { lettersForCoach } from "@/lib/phase2/letters";
import { saveLetterAction } from "@/app/actions/phase2";
import { sharedReports } from "@/lib/phase2/reports";
import { sharedFromCoachee } from "@/lib/phase2/coachee-app";
import { listAdvice } from "@/lib/phase2/between";
import { recordTimeline } from "@/lib/record/timeline";
import { rehearsalsForCoach, MOODS, VOICES, MAX_WEEKLY, MAX_MINUTES, MINUTE_CHOICES, practiceCredits } from "@/lib/rehearsal/service";
import VoiceSelect from "@/components/VoiceSelect";
import { offerRehearsalAction, cancelRehearsalAction, setStandingAction, deleteTranscriptCoachAction } from "@/app/actions/rehearsal";
import { draftReplyAction, saveAdviceAction, createCoacheeLinkAction, createConsentLinkAction, revokeCoacheeLinkAction, startPairingAction, createSponsorLinkAction, revokeSponsorLinksAction } from "@/app/actions/phase2";
import { listModels } from "@/lib/model/custom-models";
import { COACHING_TYPES, getType } from "@/lib/model/coaching-types";
import { setJobAction, setCoachingTypeAction, setCoachingModelAction, addName, createSessionAction, bookSessionAction, deleteCoacheeAction, saveGoal, setMilestones } from "@/app/actions/coachee";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; link?: string; app?: string; sponsor?: string; emailed?: string; tab?: string; found?: string; done?: string; booked?: string; rehearsal?: string; part?: string }> }) {
  const { id } = await params;
  const { error, link, app, sponsor, emailed, tab: tabParam, found, done, booked, rehearsal, part: partParam } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const c = await requireOwnCoachee(db, actor, id);
  const invoiceTo = await getInvoiceTo(db, getCipher(), actor, id);
  const vault = await loadVault(db, getCipher(), id);
  const sponsorRows = await sponsorStatus(db, actor, id);
  const fmtDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const wt = await loadWalkthrough(db, actor, id);
  const plans = await listPlans({ db, cipher: getCipher() }, actor, id);
  const results = await db.select().from(assessmentResults).where(eq(assessmentResults.coacheeId, id)).orderBy(desc(assessmentResults.importedAt));
  const sess = await db.select().from(sessions).where(eq(sessions.coacheeId, id)).orderBy(desc(sessions.number));
  const fromCoachee = await sharedFromCoachee(db, getCipher(), actor, id);
  const letters = await lettersForCoach(db, getCipher(), actor, id);
  const reportsIn = await sharedReports(db, getCipher(), actor, id);
  const rehearsalList = await rehearsalsForCoach(db, getCipher(), actor, id);
  const advice = await listAdvice(db, getCipher(), actor, id);
  const allAssessments = [...listAssessments(), ...(await listCustom(db, actor.userId))];
  const resolved = new Map(allAssessments.map((a) => [a.id, a]));
  const customOnes = await listCustom(db, actor.userId);

  const models = await listModels(db, actor.userId);
  await syncMilestones(db, id);
  const journey2 = await journeyFor(db, id);
  const pd = PlanDraft.safeParse(c.planDraft);
  const planDraft = pd.success ? pd.data : null;
  const thread = await threadForCoach(db, getCipher(), actor, id);
  const hasEmail = contactsConfigured() ? await getContacts().has("coachee", id) : false;
  const qdata = await listForCoach(db, getCipher(), actor, id);
  const cms = await db.select().from(commitmentsTable).where(eq(commitmentsTable.coacheeId, id));
  const progress = {
    ratings: await listGoalRatings(db, id),
    commitments: { open: cms.filter((x) => x.status === "open").length, kept: cms.filter((x) => x.status === "kept").length, notKept: cms.filter((x) => x.status === "not_kept").length },
    activities: await activitiesForCoach(db, getCipher(), actor, id),
    rounds: (await listRounds(db, getCipher(), actor, id)).length,
  };
  const timeline = tabParam === "record" ? await recordTimeline(db, actor, id) : [];
  const PARTS = [["start", "1 · Consent & app", "Start here. The coachee gives consent, then gets their own private page on their phone."], ["practice", "2 · Practice", "Optional. Let the coachee rehearse hard conversations out loud with a made-up AI person."], ["messages", "3 · Messages", "Short messages with the coachee, and reminder emails."], ["sponsor", "4 · Sponsor report", "Optional. A progress report for the person paying for the coaching, approved by the coachee."]] as const;
  const part = PARTS.some(([k]) => k === partParam) ? partParam! : rehearsal ? "practice" : sponsor ? "sponsor" : "start";
  const creditBalance = (await db.select({ b: coachProfiles.creditsBalance }).from(coachProfiles).where(eq(coachProfiles.userId, actor.userId)).limit(1))[0]?.b ?? 0;
  const TABS = [["overview", "Overview"], ["plan", "Plan"], ["sessions", "Sessions"], ["insights", "Insights"], ["progress", "Progress"], ["record", "Record"], ["resources", "Resources"], ["connect", "Connect"], ["setup", "Setup"]] as const;
  const tab = TABS.some(([k]) => k === tabParam) ? tabParam! : "overview";
  const mySignals = (await signalsForCoach(db, actor.userId)).filter((x) => x.coacheeId === id);
  const insight = await latestInsight(db, id);
  const doneQs = await db.select().from(questionnaireResponses).where(and(eq(questionnaireResponses.coacheeId, id), eq(questionnaireResponses.status, "completed")));
  const resAud = await db.select().from(resourceAudience).where(eq(resourceAudience.coacheeId, id));
  const resRows = resAud.length ? await db.select().from(resources).where(inArray(resources.id, resAud.map((a) => a.resourceId))) : [];
  const resById = new Map(resRows.map((r) => [r.id, r]));
  const journey = [
    { k: "Goal", done: !!goal, tab: "plan", hint: "Write the goal and what success looks like." },
    { k: "Understand", done: doneQs.length > 0 || results.length > 0, tab: "insights", hint: "Send a questionnaire or import an assessment." },
    { k: "Coach", done: sess.some((x) => x.status !== "planned"), tab: "sessions", hint: "Plan and run the first session." },
    { k: "Experiment", done: cms.length > 0, tab: "progress", hint: "Agree small experiments to try between sessions." },
    { k: "Track", done: progress.ratings.length >= 2, tab: "progress", hint: "Ask for confidence ratings to see change over time." },
  ];
  const nowIdx = journey.findIndex((j) => !j.done);
  const next = nowIdx < 0 ? null : journey[nowIdx]!;
  const self = `/coachees/${id}`;
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Coachee</span>
            <div className="row" style={{ gap: 14 }}><Avatar photo={photoOf(getCipher(), c)} label={c.label} size={56} /><h1>{c.label}</h1></div></div>
      {error ? <div className="alert bad" role="alert" style={{ marginTop: 12 }}>{error}</div> : null}
      {requestStatus(c) ? (
        <div className="alert" role="alert" style={{ marginTop: 12 }}>
          <b>{c.label} asked for everything held about them to be deleted.</b> Status: {requestStatus(c) === "in_progress" ? "In progress" : "Requested"}. Approving deletes everything at once and cannot be undone; the coachee then sees that it was approved.
          <div className="row" style={{ marginTop: 8 }}>
            {requestStatus(c) === "requested" ? <form action={markDataRequestAction.bind(null, id)}><button className="btn ghost">Mark as in progress</button></form> : null}
            <form action={approveDataRequestAction.bind(null, id)} className="row"><input name="confirm" type="text" aria-label="Type DELETE" placeholder="Type DELETE" style={{ width: 150 }} /><button className="btn danger">Approve and delete everything</button></form>
          </div>
        </div>
      ) : null}
      {c.supervisorShareDeclinedAt ? <p className="note">This coachee has said no to supervision sharing.</p> : null}
      <nav className="tabs" aria-label="Coachee sections">
        {TABS.map(([k, t]) => <Link key={k} href={`${self}?tab=${k}`} className={`tab${tab === k ? " on" : ""}`}>{t}{k === "overview" && mySignals.some((x) => x.tone === "warn") ? <span className="dot">{mySignals.filter((x) => x.tone === "warn").length}</span> : null}{k === "resources" && resAud.some((a) => a.state === "suggested") ? <span className="dot">{resAud.filter((a) => a.state === "suggested").length}</span> : null}</Link>)}
      </nav>

      {tab === "overview" ? (
        <>
          <div className="panel">
            <h2>Letters to the coachee</h2>
            <p className="note">A personal welcome when you start, and a closing letter when you finish. The coachee sees them in their app, written out by hand, once you release them.</p>
            {(["welcome", "closing"] as const).map((k) => (
              <form key={k} action={saveLetterAction.bind(null, id, k)} style={{ marginBottom: 14 }}>
                <label className="f">{k === "welcome" ? "Welcome letter" : "Closing letter"} {letters[k].released ? <span className="pill ok">Released</span> : letters[k].text ? <span className="pill">Draft</span> : null}
                  <textarea name="text" rows={5} defaultValue={letters[k].text} placeholder={k === "welcome" ? "Dear ..., I am looking forward to working with you..." : "Dear ..., as we close, here is what I saw in you..."} /></label>
                <div className="row" style={{ marginTop: 6 }}><button className="btn ghost" name="do" value="save">Save draft</button><button className="btn" name="do" value="release">{letters[k].released ? "Update letter" : "Release to coachee"}</button></div>
              </form>
            ))}
          </div>
          <div className="panel">
            <h2>The coaching journey</h2>
            <p className="note">Where this engagement is, and the next step that moves it forward.</p>
            <div className="steps">{journey.map((j, i) => <div key={j.k} className={`step ${j.done ? "done" : i === nowIdx ? "now" : ""}`}><i>{j.done ? "✓" : i + 1}</i>{j.k}</div>)}</div>
            {next ? <div className="insight" style={{ marginTop: 16 }}><div className="ico">→</div><div style={{ flex: 1 }}><b>Next: {next.k}</b><div className="why">{next.hint}</div></div><Link className="btn" href={`${self}?tab=${next.tab}`}>Go</Link></div>
              : <div className="insight good" style={{ marginTop: 16 }}><div className="ico">✓</div><div><b>Every step is under way.</b><div className="why">Keep the rhythm: sessions, experiments, check-ins. Watch the insights below.</div></div></div>}
          </div>
          <div className="panel">
            <div className="row" style={{ justifyContent: "space-between" }}><h2>What the app noticed</h2>
              <form action={reviewCoacheeAction.bind(null, id)}><input type="hidden" name="back" value={`${self}?tab=overview`} /><button className="btn ghost">{insight ? "Refresh AI review" : "Get an AI review"}</button></form></div>
            {done === "review" ? <p className="note">Review ready.</p> : null}
            {insight ? (
              <div className="insight"><div className="ico">✦</div><div style={{ flex: 1 }}><b>{insight.content.headline}</b><div className="why"><strong>Explore next:</strong> {insight.content.focus}</div>
                <ul className="clean" style={{ marginTop: 8 }}>{insight.content.steps.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
                <form action={dismissInsightAction.bind(null, insight.id)}><input type="hidden" name="back" value={`${self}?tab=overview`} /><button className="btn ghost" aria-label="Dismiss">×</button></form></div>
            ) : null}
            {mySignals.length === 0 ? <p className="note">Nothing unusual. As {c.label} uses the app, changes in confidence, follow-through and activity show up here.</p> : mySignals.map((x) => (
              <div key={x.code} className={`insight ${x.tone}`}><div className="ico">{x.tone === "warn" ? "!" : x.tone === "good" ? "✓" : "i"}</div><div style={{ flex: 1 }}><b>{x.title}</b><div className="why">{x.why}</div></div><Link className="btn ghost" href={x.href}>{x.cta}</Link></div>
            ))}
          </div>
          {progress.ratings.length > 1 ? <div className="panel"><h3>Confidence in the goal</h3><Lines labels={progress.ratings.map((r) => r.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" }))} series={[{ name: "Confidence", values: progress.ratings.map((r) => r.rating) }]} max={10} /></div> : null}
          <div className="grid">
            <div className="panel" style={{ display: "grid", placeItems: "center", margin: 0 }}><Ring value={journey2.steps.filter((x) => x.done).length} total={journey2.steps.length} label="steps of the journey done" /></div>
            <div className="card stat"><b>{sess.filter((x) => x.status !== "planned").length}</b><span>sessions held</span></div>
            <div className="card stat"><b>{progress.commitments.kept}/{progress.commitments.kept + progress.commitments.notKept + progress.commitments.open}</b><span>experiments kept</span></div>
            <div className="card stat"><b>{progress.ratings.length ? progress.ratings[progress.ratings.length - 1]!.rating : "–"}</b><span>latest confidence in the goal</span></div>
          </div>
        </>
      ) : null}

      {tab === "plan" ? (
        <>
          <div className="panel">
            <span className="eyebrow">Where you are</span>
            <div className="steps">{journey2.steps.map((st, i) => <Link key={st.k} href={`${self}?tab=${st.tab}`} style={{ textDecoration: "none", color: "inherit", flex: 1 }} className={`step ${st.done ? "done" : i === journey2.steps.findIndex((x) => !x.done) ? "now" : ""}`}><i>{st.done ? "✓" : i + 1}</i>{st.k}</Link>)}</div>
            <p className="note" style={{ textAlign: "center", margin: "10px 0 0" }}>{journey2.steps.find((x) => !x.done)?.hint ?? "Every step is under way."} This updates by itself.</p>
          </div>

          {c.planDraft && planDraft ? (
            <div className="panel" style={{ borderTop: "3px solid var(--aqua)" }}>
              <span className="eyebrow">Suggested plan · from your coachee&apos;s answers</span>
              <h2>{planDraft.goal}</h2>
              <div className="grid" style={{ margin: "12px 0" }}>
                <div className="card"><span className="eyebrow">You would see</span>{planDraft.behaviour || "–"}</div>
                <div className="card"><span className="eyebrow">Others would say</span>{planDraft.perception || "–"}</div>
                <div className="card"><span className="eyebrow">Business impact</span>{planDraft.impact || "–"}</div>
              </div>
              <p><span className="pill">{getType(planDraft.type)?.name ?? "Type: keep as is"}</span> <span className="pill">{models.find((m) => m.id === planDraft.model)?.name ?? "Model: keep as is"}</span></p>
              <h3 style={{ marginTop: 14 }}>Why this plan</h3><ul className="clean">{planDraft.why.map((w) => <li key={w}>{w}</li>)}</ul>
              {planDraft.firstSession.length ? <><h3 style={{ marginTop: 14 }}>Questions for the first session</h3><ul className="clean">{planDraft.firstSession.map((w) => <li key={w}>{w}</li>)}</ul></> : null}
              <div className="row" style={{ marginTop: 14 }}>
                <form action={acceptPlanAction.bind(null, id)}><button className="btn">Use this plan</button></form>
                <form action={buildPlanAction.bind(null, id)}><button className="btn ghost">Build again</button></form>
                <form action={discardPlanAction.bind(null, id)}><button className="btn ghost">Discard</button></form>
              </div>
              <p className="note">Nothing changes until you press Use this plan. You can adjust everything afterwards.</p>
            </div>
          ) : goal ? (
            <div className="panel">
              <span className="eyebrow">Your plan</span>
              <h2>{goal.text}</h2>
              <div className="grid" style={{ margin: "12px 0" }}>
                <div className="card"><span className="eyebrow">You would see</span>{goal.evidenceBehaviour || "–"}</div>
                <div className="card"><span className="eyebrow">Others would say</span>{goal.evidencePerception || "–"}</div>
                <div className="card"><span className="eyebrow">Business impact</span>{goal.evidenceImpact || "–"}</div>
              </div>
              <p><span className="pill">{getType(c.coachingType)?.name ?? "Type not set"}</span> <span className="pill">{(models.find((m) => m.id === c.coachingModel) ?? models[0]!).name}</span></p>
              {getType(c.coachingType) ? <p className="note">{getType(c.coachingType)!.summary} <Link href="/guide">See the guide</Link>.</p> : null}
              <form action={buildPlanAction.bind(null, id)}><button className="btn ghost">Rebuild with AI from the latest answers</button></form>
            </div>
          ) : (
            <div className="panel">
              <span className="eyebrow">Your plan</span>
              <h2>Let the app draft the plan</h2>
              <p className="lead">It reads your coachee&apos;s needs analysis, any assessments you added and the first session, then proposes the goal, what success looks like, the type of coaching and the model. You accept or adjust it.</p>
              {!journey2.needs ? (
                <div className="insight"><div className="ico">→</div><div style={{ flex: 1 }}><b>Start with the needs analysis</b><div className="why">It takes your coachee about 12 minutes and gives the plan something real to work from.</div></div><Link className="btn" href={`${self}?tab=insights`}>Send it</Link></div>
              ) : null}
              <form action={buildPlanAction.bind(null, id)} style={{ marginTop: 12 }}><button className="btn">{journey2.needs ? "Draft my plan" : "Draft from what I have so far"}</button></form>
            </div>
          )}

          <details className="panel">
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>Adjust by hand</summary>
            <form action={saveGoal.bind(null, id)} style={{ marginTop: 12 }}>
              <label className="f" htmlFor="text">Goal</label><textarea id="text" name="text" defaultValue={goal?.text ?? ""} required />
              <label className="f" htmlFor="behaviour">Behaviour: what would be seen</label><input id="behaviour" name="behaviour" type="text" defaultValue={goal?.evidenceBehaviour ?? ""} />
              <label className="f" htmlFor="perception">Perception: what others would say</label><input id="perception" name="perception" type="text" defaultValue={goal?.evidencePerception ?? ""} />
              <label className="f" htmlFor="impact">Business impact: what would change</label><input id="impact" name="impact" type="text" defaultValue={goal?.evidenceImpact ?? ""} />
              <div className="row" style={{ marginTop: 12 }}><button className="btn">Save goal</button></div>
            </form>
            <form action={setCoachingTypeAction.bind(null, id)} className="row" style={{ marginTop: 16 }}>
              <select name="type" aria-label="Type of coaching" defaultValue={c.coachingType ?? ""} style={{ width: 280 }}><option value="">Type not set</option>{COACHING_TYPES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
              <button className="btn ghost">Save type</button>
            </form>
            <form action={setCoachingModelAction.bind(null, id)} className="row" style={{ marginTop: 10 }}>
              <select name="model" aria-label="Coaching model" defaultValue={c.coachingModel} style={{ width: 280 }}>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
              <button className="btn ghost">Save model</button>
            </form>
          </details>
        </>
      ) : null}

      {tab === "sessions" ? (
        <>
      {booked ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Booked. The coachee sees it in their app.</div> : null}
      <div className="panel">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Sessions</h2>
          <form action={createSessionAction.bind(null, id)}><button className="btn">New session</button></form>
        </div>
        <table className="t"><thead><tr><th>#</th><th>When</th><th>Status</th><th></th><th>Billable</th></tr></thead><tbody>
          {sess.length === 0 ? <tr><td colSpan={5}>No sessions yet.</td></tr> : sess.map((s) => (
            <tr key={s.id}><td>{s.number}</td><td>{s.scheduledAt ? s.scheduledAt.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: s.timezone }) : <span className="note">Not booked</span>}</td><td><span className="pill">{s.status.replace("_", " ")}</span></td><td><Link href={`/sessions/${s.id}`}>Open</Link>{s.scheduledAt ? <> · <a href={`/sessions/${s.id}/ics`}>Calendar file</a></> : null}</td><td>{s.invoiceId ? <span className="pill">Invoiced</span> : <form action={setBillableAction.bind(null, id, s.id)} className="row" style={{ gap: 6 }}><input type="checkbox" name="billable" defaultChecked={s.billable} aria-label="Billable" /><input name="amount" type="number" min="0" step="0.01" placeholder="Price" defaultValue={s.amountCents != null ? s.amountCents / 100 : ""} style={{ width: 90 }} /><button className="btn ghost">Save</button></form>}</td></tr>
          ))}
        </tbody></table>
      </div>
      <div className="panel">
        <h2>Book a session</h2>
        <p className="note">The coachee sees it in their app with an &ldquo;Add to calendar&rdquo; button. You can download a calendar file for yourself from the table above. It works with Google, Outlook and Apple Calendar.</p>
        <form action={bookSessionAction.bind(null, id)}>
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            <label className="f">Date and time<input type="datetime-local" name="when" required /></label>
            <label className="f">Time zone<select name="tz" defaultValue="Asia/Dubai">{ZONES.map((z) => <option key={z} value={z}>{z.replace("_", " ")}</option>)}</select></label>
            <label className="f">Minutes<input type="number" name="minutes" min={15} max={240} step={5} defaultValue={60} style={{ width: 80 }} /></label>
          </div>
          <label className="f">Place or meeting link<input name="place" maxLength={200} placeholder="Office, or a Teams or Zoom link" style={{ width: "100%" }} /></label>
          {sess.some((s) => s.status === "planned" || s.status === "briefed") ? <label className="f">Move an existing session instead<select name="sessionId" defaultValue=""><option value="">No, book a new session</option>{sess.filter((s) => s.status === "planned" || s.status === "briefed").map((s) => <option key={s.id} value={s.id}>Session {s.number}</option>)}</select></label> : null}
          <div className="row"><button className="btn">Book it</button></div>
        </form>
      </div>
        </>
      ) : null}

      {tab === "insights" ? (
        <>
          <div className="pagehead"><p className="lead" style={{ margin: 0 }}>Questionnaires and assessments tell you where to look. Each one below says what it measures, what the result means and which conversation it opens. <Link href="/assessments">Not sure which to use? Open the assessments guide.</Link></p></div>
      <ResultsSummary coacheeId={id} scores={wt.scores} gaps={wt.gaps} plans={plans} />
      <InsightsHub coacheeId={id} plugins={resolved} results={results} open={qdata.open} extraCustom={customOnes} />
      {results.length ? (
        <div className="panel" id="share-results"><h2>Show results to the coachee</h2>
          <p className="note">Pick the results this coachee can see in their own app, under My reports. They see the scores only, and you can withdraw a result at any time.</p>
          <table className="t"><thead><tr><th>Assessment</th><th>Round</th><th>Date</th><th></th></tr></thead><tbody>
            {results.map((r) => (
              <tr key={r.id}><td>{resolved.get(r.assessmentId)?.name ?? r.assessmentId}</td><td>{r.label || "Result"}</td><td>{r.importedAt.toLocaleDateString("en-GB")}</td>
                <td><form action={shareResultAction.bind(null, id, r.id, !r.sharedWithCoacheeAt)}><button className="btn ghost">{r.sharedWithCoacheeAt ? "Shared · Withdraw" : "Share with coachee"}</button></form></td></tr>
            ))}
          </tbody></table>
        </div>
      ) : null}
      <QuestionnairePanel coacheeId={id} data={qdata} />
        </>
      ) : null}

      {tab === "progress" ? (
        <>
      <ProgressPanel coacheeId={id} data={progress} />
        </>
      ) : null}

      {tab === "record" ? (
        <div className="panel">
          <h2>Everything on record</h2>
          <p className="lead">Sessions, assessments, questionnaires, 360 rounds, notes shared with you and practice conversations, newest first.</p>
          {timeline.length ? <ul className="clean">{timeline.map((x, i) => <li key={i}><span className="pill">{x.kind}</span> {x.title}{x.detail ? ` · ${x.detail}` : ""} <span className="note">{x.at.toLocaleDateString("en-GB")}</span></li>)}</ul> : <p className="note">Nothing yet.</p>}
        </div>
      ) : null}
      {tab === "resources" ? (
        <>
          <div className="panel">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div><h2>Resources for {c.label}</h2><p className="note" style={{ margin: 0 }}>Found by the app from the goal and themes, or added by you. Share the good ones; they appear in the coachee&apos;s own page.</p></div>
              <form action={findResourcesAction.bind(null, id)}><input type="hidden" name="back" value={`${self}?tab=resources`} /><button className="btn">Find resources</button></form>
            </div>
            {found !== undefined ? <p className="note">{Number(found) ? `${found} new suggestion${found === "1" ? "" : "s"}.` : "No new suggestions this time."}</p> : null}
          </div>
          {resAud.filter((a) => a.state !== "dismissed").length === 0 ? <div className="panel"><p style={{ margin: 0 }}>Nothing yet. Press Find resources, or add your own on the <Link href="/resources?tab=add">Resources page</Link>.</p></div> : (
            <div className="grid">{resAud.filter((a) => a.state !== "dismissed").map((a) => { const r = resById.get(a.resourceId); if (!r) return null; return (
              <div key={a.id} className="card"><span className="pill">{r.kind}</span> <span className="note">{r.source}</span> <span className={`pill ${a.state === "shared" ? "ok" : "warn"}`}>{a.state === "shared" ? "Shared" : "Suggested"}</span>
                <h3 style={{ margin: "8px 0 4px" }}><a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></h3>
                <p className="note" style={{ margin: "0 0 8px" }}>{a.reason ?? r.note}</p>
                {a.state === "suggested" ? <div className="row"><form action={decideSuggestionAction.bind(null, a.id, "share")}><input type="hidden" name="back" value={`${self}?tab=resources`} /><button className="btn">Share</button></form><form action={decideSuggestionAction.bind(null, a.id, "dismiss")}><input type="hidden" name="back" value={`${self}?tab=resources`} /><button className="btn ghost">Not useful</button></form></div> : <p className="note" style={{ margin: 0 }}>{a.viewedAt ? "Opened by the coachee" : "Not opened yet"}</p>}
              </div>); })}</div>
          )}
        </>
      ) : null}

      {tab === "connect" ? (
        <>
      <nav className="tabs" aria-label="Connect steps" style={{ marginTop: 16, marginBottom: 6 }}>
        {PARTS.map(([k, t, hint]) => <Link key={k} href={`${self}?tab=connect&part=${k}`} className={`tab${part === k ? " on" : ""}`}>{t}</Link>)}
      </nav>
      <p className="note" style={{ margin: "6px 0 0" }}>{PARTS.find(([k]) => k === part)![2]}</p>
      {part === "start" ? (
        <>
      <div className="panel" style={{ marginTop: 16 }}>
        <h2>Coachee consent link</h2>
        <p className="lead">Send the coachee a private link so they can give, review or withdraw consent themselves. No account needed.</p>
        {link ? <div className="alert" style={{ marginBottom: 12 }}>{emailed ? "Emailed. " : ""}Link (shown once, valid 14 days): <code>{`${process.env.APP_URL ?? ""}/consent/${link}`}</code></div> : null}
        <div className="row">
          <form action={startPairingAction.bind(null, id)}><button className="btn">Pair in person (QR)</button></form>
          <form action={createConsentLinkAction.bind(null, id)} className="row"><input name="email" type="email" aria-label="Email the link to (optional, not stored)" placeholder="Email it to (optional)" style={{ width: 220 }} /><button className="btn ghost">Create a consent link</button></form>
        </div>
        <p className="note">In person: show the QR, the coachee scans it with their phone camera, reads and agrees, and your screen updates at once.</p>
      </div>
      <div className="panel">
        <h2>Coachee&apos;s own page</h2>
        <p className="lead">A private phone page for goals, experiments, notes and your approved feedback. Valid 90 days.</p>
        {app ? <div className="alert" style={{ marginBottom: 12 }}>{emailed ? "Emailed. " : ""}Link (shown once): <code>{`${process.env.APP_URL ?? ""}/me/${app}`}</code></div> : null}
        <div className="row"><form action={createCoacheeLinkAction.bind(null, id)} className="row"><input name="email" type="email" aria-label="Email the link to (optional, not stored)" placeholder="Email it to (optional)" style={{ width: 220 }} /><button className="btn ghost">Create a link</button></form><form action={revokeCoacheeLinkAction.bind(null, id)}><button className="btn ghost">Switch off existing links</button></form></div>
        {fromCoachee.length ? <><h3>From the coachee</h3><ul className="clean">{fromCoachee.map((n) => <li key={n.id}><span className="pill">{n.kind === "topic" ? "Topic" : n.kind === "reflection" ? "Reflection" : "Note"}</span> {n.text}
        {reportsIn.length ? <><h3>Assessment reports released by the coachee</h3><ul className="clean">{reportsIn.map((r) => <li key={r.id}><details><summary>{r.title} <span className="note">{r.at.toLocaleDateString("en-GB")}</span></summary><p className="note" style={{ whiteSpace: "pre-line", maxHeight: 300, overflow: "auto" }}>{r.text.slice(0, 6000)}{r.text.length > 6000 ? " ..." : ""}</p></details></li>)}</ul><p className="note">The AI uses these (names removed) when it drafts insights and plans for this coachee.</p></> : null}
          {n.kind === "reflection" ? (() => {
            const r = advice.find((a) => a.sourceNoteId === n.id);
            return r ? (
              <form action={saveAdviceAction.bind(null, `/coachees/${id}?tab=connect`, r.id)} style={{ marginTop: 6 }}>
                <textarea name="text" rows={4} aria-label="Reply to the reflection" defaultValue={r.text} />
                <label className="f"><input type="checkbox" name="approve" defaultChecked={r.approved} /> Approved: show it to the coachee</label>
                <div className="row"><button className="btn ghost">Save</button><span className="pill">{r.approved ? "Visible" : "Draft"}</span></div>
              </form>
            ) : <form action={draftReplyAction.bind(null, id, n.id)} style={{ marginTop: 6 }}><button className="btn ghost">Draft a reply with AI</button><span className="note"> You edit and approve it before they see it.</span></form>;
          })() : null}
        </li>)}</ul></> : null}
      </div>
        </>
      ) : null}
      {part === "practice" ? (
        <>
      <div className="panel">
        <span className="eyebrow">Practice conversations</span>
        <h2 style={{ marginTop: 4 }}>Let {c.label ?? "your coachee"} practise between sessions</h2>
        <p className="lead">Your coachee talks out loud with an AI practice partner. In an open session they choose what to work on: their own ideas, presentations, or a conversation to rehearse, and they can add a PDF. You can also send them your own scenarios. Four steps: switch it on, set the limits, add optional scenarios, save. The coachee then agrees on their own phone and practises any time within your limits.</p>
        {rehearsal === "standing" ? <div className="alert" style={{ marginBottom: 12 }}>Saved.</div> : null}
        <form action={setStandingAction.bind(null, id)}>
          <h3>1. Switch it on</h3>
          <label className="row" style={{ gap: 8 }}><input type="checkbox" name="enabled" defaultChecked={c.practiceEnabled} /> Practice is on for this coachee</label>
          <h3>2. Set the limits</h3>
          <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
            <label className="f">Practices a week (up to {MAX_WEEKLY})<select name="weekly" defaultValue={String(c.practiceWeekly)}>{Array.from({ length: MAX_WEEKLY }, (_, k) => k + 1).map((n) => <option key={n} value={n}>{n} a week</option>)}</select></label>
            <label className="f">Length of each (up to {MAX_MINUTES} min)<select name="minutes" defaultValue={String(c.practiceMinutes)}>{MINUTE_CHOICES.map((m) => <option key={m} value={m}>{m} minutes · {practiceCredits(m)} credits</option>)}</select></label>
          </div>
          <p className="note"><b>Credits:</b> each practice uses {practiceCredits(c.practiceMinutes)} credits from your balance (or your team pool), taken when the coachee starts it. At most {c.practiceWeekly} a week means up to {c.practiceWeekly * practiceCredits(c.practiceMinutes)} credits a week. Your balance: {creditBalance} credits.</p>
          <h3>3. Scenarios from you (optional)</h3>
          <p className="note">The coachee always has an open session. These are extra, for rehearsing something you choose. Give each a made-up first name and a short situation. Use no real names. Leave a character empty to skip it.</p>
          {[1, 2, 3].map((n) => { const x = (c.practiceScenarios ?? [])[n - 1]; return (
            <div key={n} className="panel" style={{ margin: "10px 0" }}>
              <b>Character {n}</b>
              <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "end" }}>
                <label className="f">Made-up first name<input type="text" name={`p${n}`} defaultValue={x?.personaName ?? ""} maxLength={25} placeholder="e.g. Sam" style={{ width: 170 }} /></label>
                <label className="f">Mood<select name={`m${n}`} defaultValue={x?.mood ?? "neutral"}>{MOODS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
                <div className="f"><div style={{ margin: "12px 0 5px", fontWeight: 500, fontSize: 14.5 }}>Voice</div><VoiceSelect name={`v${n}`} defaultValue={x?.voice ?? "marin"} voices={VOICES} /></div>
              </div>
              <label className="f">The situation<textarea name={`s${n}`} rows={3} maxLength={700} defaultValue={x?.scenario ?? ""} placeholder="e.g. A team lead who has just been told their project is being cut and feels it was unfair. You are telling them." /></label>
            </div>); })}
          <h3>4. Save</h3>
          <button className="btn">Save practice settings</button>
        </form>
        <p className="note" style={{ marginTop: 10 }}>{c.practiceConsentAt ? "The coachee has agreed to the practice terms." : "The coachee has not agreed to the practice terms yet. They will be asked on their phone the first time they open Practice."} Conversations are saved as text (no audio), encrypted, readable by you and the coachee, and deleted after 12 months.</p>
        {rehearsalList.length ? <><h3>Practice so far</h3><ul className="clean">{rehearsalList.map((r) => <li key={r.id}><span className="pill">{r.status}</span> {r.personaName}, {r.mood}{r.seconds ? ` · ${Math.round(r.seconds / 60)} min` : ""}{r.standing ? <span className="pill">standing</span> : null}{r.summary ? <div className="note" style={{ whiteSpace: "pre-wrap" }}>Shared summary: {r.summary}</div> : null}{r.transcript ? <details><summary>Transcript</summary>{r.transcript.map((t, i) => <p key={i} style={{ margin: "4px 0" }}><b>{t.who === "me" ? "Coachee" : r.personaName}:</b> {t.text}</p>)}<form action={deleteTranscriptCoachAction.bind(null, id, r.id)}><button className="btn ghost">Delete transcript</button></form></details> : null}{r.status === "offered" || r.status === "consented" ? <form action={cancelRehearsalAction.bind(null, id, r.id)} style={{ display: "inline" }}> <button className="btn ghost">Cancel</button></form> : null}</li>)}</ul></> : null}
      </div>
        </>
      ) : null}
      {part === "messages" ? (
        <>
      <div className="panel" id="messages">
        <h2>Messages</h2>
        <p className="lead">Short messages between you and this coachee, in their coaching space. They get a generic notification (push, and email if you add an address below). Not for urgent or crisis matters.</p>
        <Chat me="coach" themName={c.label} messages={thread.map((m) => ({ id: m.id, from: m.from, text: m.text, at: new Date(m.at).toISOString(), read: m.read }))} action={sendCoachMessageAction.bind(null, id)} />
        <p className="note" style={{ marginTop: 10 }}>Want a notification on this device when a coachee writes to you? Turn it on in <a href="/settings">Settings</a>.</p>
        <h3 style={{ marginTop: 20 }}>Reminder emails</h3>
        {hasEmail ? (
          <div className="row"><span className="pill">Address saved</span><form action={removeContactAction.bind(null, id)}><button className="btn ghost">Remove the address</button></form></div>
        ) : contactsConfigured() ? (
          <form action={saveContactAction.bind(null, id)}>
            <p className="note">The address is kept encrypted in a separate database, used only for reminders and message notices, never shown here again, and deleted with the coachee. Emails never mention the coaching itself and carry an unsubscribe link.</p>
            <input name="email" type="email" aria-label="Coachee email for reminders" placeholder="Coachee email" style={{ width: 260 }} />
            <label className="f"><input type="checkbox" name="agreed" /> The coachee agreed to get reminder emails.</label>
            <div className="row"><button className="btn ghost">Save address</button></div>
          </form>
        ) : <p className="note">The separate contacts database is not set up on this server.</p>}
      </div>
        </>
      ) : null}
      {part === "sponsor" ? (
        <>
      <div className="panel">
        <h2>Progress report for a sponsor</h2>
        <p className="lead">For the person sponsoring the coaching. You choose which parts to ask about. The coachee sees exactly what each part would say, in their own app, and approves each one. The sponsor sees nothing until then. No session content, notes or assessments, ever. Valid 60 days.</p>
        {sponsor ? <div className="alert" style={{ marginBottom: 12 }}>Link for the sponsor (shown once, it shows nothing until the coachee approves): <code>{`${process.env.APP_URL ?? ""}/s/${sponsor}`}</code></div> : null}
        {sponsorRows.length ? <div style={{ marginBottom: 12 }}>{sponsorRows.map((r) => <p key={r.id} className="note" style={{ margin: "4px 0" }}>{r.status === "awaiting" ? "Waiting for the coachee to answer." : r.status === "active" ? `Approved by the coachee: ${r.approved.join(", ")}.` : r.status === "declined" ? "The coachee declined." : "Withdrawn."} Asked {fmtDate(r.createdAt)}.</p>)}</div> : null}
        <form action={createSponsorLinkAction.bind(null, id)}>
          {SECTIONS.map((x) => <label key={x.key} className="f" style={{ display: "block" }}><input type="checkbox" name="section" value={x.key} defaultChecked={x.key !== "themes"} /> <b>{x.title}</b> <span className="note">{x.blurb}</span></label>)}
          <label className="f" style={{ display: "block", marginTop: 8 }}>Themes note (only if you ticked it; the coachee reads it first, so leave out names)<textarea name="themes" rows={3} maxLength={600} style={{ width: "100%" }} /></label>
          <div className="row"><button className="btn ghost">Ask the coachee to approve</button></div>
        </form>
        <form action={revokeSponsorLinksAction.bind(null, id)} style={{ marginTop: 8 }}><button className="btn ghost">Switch off sponsor links</button></form>
      </div>
        </>
      ) : null}
        </>
      ) : null}

      {tab === "setup" ? (
        <>
      <div className="panel">
        <h2>Role</h2>
        <p className="note">Used to make examples, questions and commitments specific to their job. Only the level goes to the AI, and the title only if it passes the privacy check.</p>
        <form action={setJobAction.bind(null, id)} className="row">
          <input name="title" type="text" aria-label="Job title" placeholder="Job title" defaultValue={c.jobTitle ?? ""} style={{ width: 240 }} />
          <select name="level" aria-label="Job level" defaultValue={c.jobLevel ?? ""} style={{ width: 240 }}><option value="">Level not set</option>{JOB_LEVELS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          <button className="btn ghost">Save role</button>
        </form>
      </div>
      <div className="panel">
        <h2>Invoice details (optional)</h2>
        <p className="note">Skip this if you bill in your own system. These feed your invoices: who they are addressed to, which can be the coachee or their company.</p>
        <form action={saveInvoiceToAction.bind(null, id)}>
          <label className="f">Invoice to (person or company name)<input name="name" defaultValue={invoiceTo.name} style={{ width: "100%" }} /></label>
          <label className="f">Company details and address<textarea name="details" rows={3} defaultValue={invoiceTo.details} /></label>
          <label className="f">Invoice email<input name="email" type="email" defaultValue={invoiceTo.email} style={{ width: "100%" }} /></label>
          <label className="f">VAT or tax number<input name="tax" defaultValue={invoiceTo.tax} /></label>
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Save invoice details</button></div>
        </form>
      </div>
      <div className="panel">
        <h2>Names the app will replace</h2>
        <p className="note">Held encrypted. Only you can see them. Add anyone the coachee mentions so they are replaced automatically.</p>
        <table className="t"><thead><tr><th>Real name</th><th>Replaced with</th></tr></thead><tbody>
          {vault.map((v) => <tr key={v.label}><td>{v.value}</td><td>{v.label}</td></tr>)}
        </tbody></table>
        <form action={addName.bind(null, id)} className="row" style={{ marginTop: 12 }}>
          <select name="kind" aria-label="Type" style={{ width: 160 }}><option value="person">Person</option><option value="organisation">Company</option><option value="place">Place</option><option value="role">Job title</option><option value="other">Other</option></select>
          <input name="value" type="text" aria-label="Name" placeholder="Name to replace" style={{ width: 240 }} />
          <button className="btn ghost">Add</button>
        </form>
      </div>
      <div className="panel">
        <h2>Delete this coachee</h2>
        <p className="note">Removes everything held about them: transcripts, debriefs, commitments, assessments, shares and the vault. This cannot be undone.</p>
        <form action={deleteCoacheeAction.bind(null, id)} className="row">
          <input name="confirm" type="text" aria-label="Type DELETE" placeholder="Type DELETE" style={{ width: 180 }} />
          <button className="btn danger">Delete everything</button>
        </form>
      </div>
        </>
      ) : null}
    </Shell>
  );
}
