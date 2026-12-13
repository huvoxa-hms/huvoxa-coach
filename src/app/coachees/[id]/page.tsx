import { notFound } from "next/navigation";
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
import { setBillableAction, saveInvoiceToAction, setInvoicingEnabledAction } from "@/app/actions/billings";
import { getInvoiceTo } from "@/lib/billings/service";
import { lettersForCoach } from "@/lib/phase2/letters";
import { saveLetterAction } from "@/app/actions/phase2";
import { sharedReports } from "@/lib/phase2/reports";
import { sharedFromCoachee } from "@/lib/phase2/coachee-app";
import { listAdvice } from "@/lib/phase2/between";
import ChangeEvidence from "@/components/ChangeEvidence";
import ResultsTiles from "@/components/ResultsTiles";
import { experimentResults } from "@/lib/phase2/coachee-app";
import { experimentCheckins } from "@/lib/db/schema";
import { listEvidence, loadBaseline } from "@/lib/evidence/service";
import { ReviewPanel, PrivacyPanel } from "@/components/ReviewPanel";
import { buildReview } from "@/lib/review/service";
import CoachPath from "@/components/CoachPath";
import { pathStates } from "@/lib/path/next";
import { recordTimeline } from "@/lib/record/timeline";
import { rehearsalsForCoach, MOODS, VOICES, MAX_WEEKLY, MAX_MINUTES, MINUTE_CHOICES, practiceCredits } from "@/lib/rehearsal/service";
import VoiceSelect from "@/components/VoiceSelect";
import { offerRehearsalAction, cancelRehearsalAction, setStandingAction, deleteTranscriptCoachAction } from "@/app/actions/rehearsal";
import { draftReplyAction, saveAdviceAction, createCoacheeLinkAction, createConsentLinkAction, revokeCoacheeLinkAction, startPairingAction, createSponsorLinkAction, revokeSponsorLinksAction } from "@/app/actions/phase2";
import { listModels } from "@/lib/model/custom-models";
import { COACHING_TYPES, getType } from "@/lib/model/coaching-types";
import { setJobAction, setCoachingTypeAction, setCoachingModelAction, addName, createSessionAction, bookSessionAction, deleteCoacheeAction, saveGoal, setMilestones } from "@/app/actions/coachee";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; link?: string; app?: string; sponsor?: string; emailed?: string; tab?: string; v?: string; found?: string; done?: string; booked?: string; rehearsal?: string; part?: string }> }) {
  const { id } = await params;
  const { error, link, app, sponsor, emailed, tab: tabParam, v: viewParam, found, done, booked, rehearsal, part: partParam } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const c = await requireOwnCoachee(db, actor, id).catch(() => null);
  if (!c) notFound();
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
  const pstate = (await pathStates(db, [id])).get(id)!;
  const evidence = tabParam === "progress" ? await listEvidence(db, getCipher(), actor, id) : [];
  const ckRows = tabParam === "progress" ? await db.select().from(experimentCheckins).where(eq(experimentCheckins.coacheeId, id)) : [];
  const review = tabParam === "progress" ? await buildReview(db, id) : null;
  const base = tabParam === "progress" ? await loadBaseline(db, getCipher(), id) : null;
  const timeline = tabParam === "record" ? await recordTimeline(db, actor, id) : [];
  const PARTS = [["start", "1 · Get them started", "Consent, then their link."], ["practice", "2 · Let them practise", "AI partner between sessions."], ["messages", "3 · Stay in touch", "Messages and reminders."], ["sponsor", "4 · Report to a sponsor", "For whoever pays."]] as const;
  const CN_ICON: Record<string, string> = { start: "✓", practice: "◉", messages: "✉", sponsor: "▤" };
  const part = PARTS.some(([k]) => k === partParam) ? partParam! : rehearsal ? "practice" : sponsor ? "sponsor" : "start";
  const creditBalance = (await db.select({ b: coachProfiles.creditsBalance }).from(coachProfiles).where(eq(coachProfiles.userId, actor.userId)).limit(1))[0]?.b ?? 0;
  const TABS = [["overview", "Overview"], ["plan", "Plan"], ["sessions", "Sessions"], ["insights", "Insights"], ["progress", "Progress"], ["resources", "Resources"], ["connect", "Their app"]] as const;
  // Record and Setup are still reachable (Account menu, and the Settings button on the coachee card) but no longer crowd the tab bar.
  const HIDDEN_TABS = ["record", "setup"] as const;
  const TAB_ICON: Record<string, string> = { overview: "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z", plan: "M5 4h14v16H5zM9 9h6M9 13h6M9 17h3", sessions: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", insights: "M4 20V10M10 20V4M16 20v-7M22 20H2", progress: "M3 17l6-6 4 4 8-9M15 6h6v6", record: "M12 7v5l3 2M3 12a9 9 0 1018 0 9 9 0 10-18 0", resources: "M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5zM4 20.5A2.5 2.5 0 006.5 23H20", connect: "M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1", setup: "M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6" };
  const tab = TABS.some(([k]) => k === tabParam) || (HIDDEN_TABS as readonly string[]).includes(tabParam ?? "") ? tabParam! : "overview";
  const mySignals = (await signalsForCoach(db, actor.userId)).filter((x) => x.coacheeId === id);
  const insight = await latestInsight(db, id);
  const doneQs = await db.select().from(questionnaireResponses).where(and(eq(questionnaireResponses.coacheeId, id), eq(questionnaireResponses.status, "completed")));
  const resAud = await db.select().from(resourceAudience).where(eq(resourceAudience.coacheeId, id));
  const resRows = resAud.length ? await db.select().from(resources).where(inArray(resources.id, resAud.map((a) => a.resourceId))) : [];
  const resById = new Map(resRows.map((r) => [r.id, r]));
  const journey = [
    { k: "Goal", done: !!goal, tab: "plan", hint: "Write the goal and what success looks like." },
    { k: "Understand", done: doneQs.length > 0 || results.length > 0, tab: "insights", hint: "Send a questionnaire or import an assessment." },
    { k: "Coach", done: sess.some((x) => ["analysed", "closed", "notes_only", "awaiting_approval"].includes(x.status)), tab: "sessions", hint: "Plan and run the first session." },
    { k: "Experiment", done: cms.length > 0, tab: "progress", hint: "Agree small experiments to try between sessions." },
    { k: "Track", done: progress.ratings.length >= 2, tab: "progress", hint: "Ask for confidence ratings to see change over time." },
  ];
  const nowIdx = journey.findIndex((j) => !j.done);
  const next = nowIdx < 0 ? null : journey[nowIdx]!;
  const self = `/coachees/${id}`;
  return (
    <Shell name={name}>
      <div className="ch-hero">
        <Link href="/coachees" className="ch-back" aria-label="All coachees">← Coachees</Link>
        <div className="ch-top">
          <Avatar photo={photoOf(getCipher(), c)} label={c.label} size={64} />
          <div style={{ minWidth: 0 }}>
            <h1>{c.label}</h1>
            <div className="ch-chips">
              {c.status === "example" ? <span className="pill">Example</span> : null}
              {c.jobTitle ? <span className="pill">{c.jobTitle}</span> : null}
              {c.jobLevel ? <span className="pill">{JOB_LEVELS.find((l) => l.id === c.jobLevel)?.name ?? c.jobLevel}</span> : null}
              {mySignals.some((x) => x.tone === "warn") ? <span className="pill warn">{mySignals.filter((x) => x.tone === "warn").length} to look at</span> : null}
            </div>
          </div>
        </div>
        <div className="ch-dots" aria-label="Coaching journey">
          {journey.map((j, i) => <Link key={j.k} href={`${self}?tab=${j.tab}`} className={`ch-dot ${j.done ? "done" : i === nowIdx ? "now" : ""}`}><i>{j.done ? "✓" : i + 1}</i><span>{j.k}</span></Link>)}
        </div>
        {tab === "overview" ? null : next ? <Link className="ch-next" href={`${self}?tab=${next.tab}`}><span><b>Next: {next.k}</b>{next.hint}</span><i aria-hidden="true">→</i></Link>
          : <div className="ch-next done"><span><b>Every step is under way</b>Keep the rhythm: sessions, experiments, check-ins.</span><i aria-hidden="true">✓</i></div>}
      </div>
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
        {TABS.map(([k, t]) => <Link key={k} href={`${self}?tab=${k}`} className={`tab${tab === k ? " on" : ""}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={TAB_ICON[k]} /></svg><span>{t}</span>{k === "overview" && mySignals.some((x) => x.tone === "warn") ? <span className="dot">{mySignals.filter((x) => x.tone === "warn").length}</span> : null}{k === "resources" && resAud.some((a) => a.state === "suggested") ? <span className="dot">{resAud.filter((a) => a.state === "suggested").length}</span> : null}</Link>)}
      </nav>

      {tab === "overview" ? <CoachPath coacheeId={id} name={c.label ?? "your coachee"} state={pstate} /> : null}
      {tab === "overview" ? (
        <>
          <div className="ov-tiles">
            <div className="ov-t"><b>{sess.filter((x) => ["analysed", "closed", "notes_only", "awaiting_approval"].includes(x.status)).length}</b><span>sessions held</span></div>
            <div className="ov-t"><b>{progress.commitments.kept}<small>/{progress.commitments.kept + progress.commitments.notKept + progress.commitments.open}</small></b><span>experiments kept</span></div>
            <div className="ov-t"><b>{progress.ratings.length ? progress.ratings[progress.ratings.length - 1]!.rating : "–"}<small>/10</small></b><span>confidence in the goal</span></div>
            <div className="ov-t"><b>{journey.filter((x) => x.done).length}<small>/{journey.length}</small></b><span>journey steps done</span></div>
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
            {mySignals.length === 0 ? <p className="note">All quiet. Changes in confidence, follow-through and activity show up here.</p> : mySignals.map((x) => (
              <div key={x.code} className={`insight ${x.tone}`}><div className="ico">{x.tone === "warn" ? "!" : x.tone === "good" ? "✓" : "i"}</div><div style={{ flex: 1 }}><b>{x.title}</b><div className="why">{x.why}</div></div><Link className="btn ghost" href={x.href}>{x.cta}</Link></div>
            ))}
          </div>
          {progress.ratings.length > 1 ? <div className="panel"><h3>Confidence in the goal</h3><Lines labels={progress.ratings.map((r) => r.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" }))} series={[{ name: "Confidence", values: progress.ratings.map((r) => r.rating) }]} max={10} /></div> : null}
          <details className="panel ch-acc">
            <summary><b>Letters to the coachee</b><small>Welcome and closing, in their app</small></summary>
            {(["welcome", "closing"] as const).map((k) => (
              <form key={k} action={saveLetterAction.bind(null, id, k)} style={{ marginBottom: 14 }}>
                <label className="f">{k === "welcome" ? "Welcome letter" : "Closing letter"} {letters[k].released ? <span className="pill ok">Released</span> : letters[k].text ? <span className="pill">Draft</span> : null}
                  <textarea name="text" rows={5} defaultValue={letters[k].text} placeholder={k === "welcome" ? "Dear ..., I am looking forward to working with you..." : "Dear ..., as we close, here is what I saw in you..."} /></label>
                <div className="row" style={{ marginTop: 6 }}><button className="btn ghost" name="do" value="save">Save draft</button><button className="btn" name="do" value="release">{letters[k].released ? "Update letter" : "Release to coachee"}</button></div>
              </form>
            ))}
          </details>
        </>
      ) : null}

      {tab === "plan" ? (
        <>
          {c.planDraft && planDraft ? (
            <div className="panel" style={{ borderTop: "3px solid var(--aqua)" }}>
              <span className="eyebrow">Suggested plan · from your coachee&apos;s answers</span>
              <h2>{planDraft.goal}</h2>
              <div className="pl-grid">
                <div className="pl-t see"><i>◉</i><span className="eyebrow">You would see</span>{planDraft.behaviour || "–"}</div>
                <div className="pl-t say"><i>❝</i><span className="eyebrow">Others would say</span>{planDraft.perception || "–"}</div>
                <div className="pl-t imp"><i>↗</i><span className="eyebrow">Business impact</span>{planDraft.impact || "–"}</div>
              </div>
              <p><span className="pill">{getType(planDraft.type)?.name ?? "Type: keep as is"}</span> <span className="pill">{models.find((m) => m.id === planDraft.model)?.name ?? "Model: keep as is"}</span></p>
              <h3 style={{ marginTop: 14 }}>Why this plan</h3><ul className="clean">{planDraft.why.map((w) => <li key={w}>{w}</li>)}</ul>
              {planDraft.firstSession.length ? <><h3 style={{ marginTop: 14 }}>Questions for the first session</h3><ul className="clean">{planDraft.firstSession.map((w) => <li key={w}>{w}</li>)}</ul></> : null}
              <div className="row" style={{ marginTop: 14 }}>
                <form action={acceptPlanAction.bind(null, id)}><button className="btn">Use this plan</button></form>
                <form action={buildPlanAction.bind(null, id)}><button className="btn ghost">Build again</button></form>
                <form action={discardPlanAction.bind(null, id)}><button className="btn ghost">Discard</button></form>
              </div>
              <p className="note">Nothing changes until you press Use this plan.</p>
            </div>
          ) : goal ? (
            <div className="panel">
              <span className="eyebrow">The goal · what this coaching is for</span>
              <h2>{goal.text}</h2>
              <p className="note" style={{ margin: "0 0 10px" }}>This is {c.label}&apos;s goal, in one sentence. Below is how you will both know it is working: what you would see, what others would say, and the business impact. {c.label} sees this in their own app.</p>
              <div className="pl-grid">
                <div className="pl-t see"><i>◉</i><span className="eyebrow">You would see</span>{goal.evidenceBehaviour || "–"}</div>
                <div className="pl-t say"><i>❝</i><span className="eyebrow">Others would say</span>{goal.evidencePerception || "–"}</div>
                <div className="pl-t imp"><i>↗</i><span className="eyebrow">Business impact</span>{goal.evidenceImpact || "–"}</div>
              </div>
              <p><span className="pill">{getType(c.coachingType)?.name ?? "Type not set"}</span> <span className="pill">{(models.find((m) => m.id === c.coachingModel) ?? models[0]!).name}</span></p>
              {getType(c.coachingType) ? <p className="note">{getType(c.coachingType)!.summary} <Link href="/guide">See the guide</Link>.</p> : null}
              <form action={buildPlanAction.bind(null, id)}><button className="btn ghost">Rebuild with AI from the latest answers</button></form>
            </div>
          ) : (
            <div className="panel">
              <span className="eyebrow">Your plan</span>
              <h2>Let the app draft the plan</h2>
              <p className="lead">It reads the needs analysis, assessments and first session, then proposes the goal, what success looks like and the model. You accept or adjust.</p>
              {!journey2.needs ? (
                <div className="insight"><div className="ico">→</div><div style={{ flex: 1 }}><b>Start with the needs analysis</b><div className="why">About 12 minutes for your coachee. Gives the plan something real to work from.</div></div><Link className="btn" href={`${self}?tab=insights`}>Send it</Link></div>
              ) : null}
              <form action={buildPlanAction.bind(null, id)} style={{ marginTop: 12 }}><button className="btn">{journey2.needs ? "Draft my plan" : "Draft from what I have so far"}</button></form>
            </div>
          )}

          <details className="panel ch-acc">
            <summary><b>Adjust by hand</b><small>Goal, type and model</small></summary>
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
        {sess.length === 0 ? <div className="empty"><i>◷</i><b>No sessions yet</b><span>Book the first one below, or start a session now.</span></div> : (
          <div className="sc-list">{sess.map((s) => (
            <div key={s.id} className={`sc ${s.status}`}>
              <div className="sc-n">{s.number}</div>
              <div className="sc-b">
                <b>{s.scheduledAt ? s.scheduledAt.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: s.timezone }) : "Not booked"}</b>
                <span className="pill">{s.status.replace("_", " ")}</span>
                {s.invoiceId ? <span className="pill">Invoiced</span> : null}
              </div>
              <div className="sc-a"><Link className="btn ghost" href={`/sessions/${s.id}`}>Open</Link>{s.scheduledAt ? <a className="btn ghost" href={`/sessions/${s.id}/ics`}>Calendar</a> : null}</div>
              {s.invoiceId ? null : <details className="sc-bill"><summary>Billing</summary><form action={setBillableAction.bind(null, id, s.id)} className="row" style={{ gap: 6 }}><label className="row" style={{ gap: 6 }}><input type="checkbox" name="billable" defaultChecked={s.billable} /> Billable</label><input name="amount" type="number" min="0" step="0.01" placeholder="Price" defaultValue={s.amountCents != null ? s.amountCents / 100 : ""} style={{ width: 100 }} /><button className="btn ghost">Save</button></form></details>}
            </div>))}
          </div>)}
      </div>
      <details className="panel ch-acc" open={sess.length === 0}>
        <summary><b>Book a session</b><small>They see it in their app with Add to calendar</small></summary>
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
      </details>
        </>
      ) : null}

      {tab === "insights" ? (() => {
        const nQ = qdata.done.length, nA = results.length, nF = progress.rounds;
        const have = nQ + nA > 0;
        const view = ["overview", "q", "a", "f"].includes(viewParam ?? "") ? viewParam! : have ? "overview" : "q";
        const VIEWS: [string, string, string, number][] = [["overview", "Overview", "◎", nQ + nA], ["q", "Questionnaires", "✎", nQ], ["a", "Assessments", "▦", nA], ["f", "360 feedback", "⟲", nF]];
        return (
        <>
          <div className="sub-nav" role="tablist" aria-label="Insights">
            {VIEWS.map(([k, t2, ic, n]) => <Link key={k} href={`${self}?tab=insights&v=${k}`} className={`sub-t${view === k ? " on" : ""}`}><i>{ic}</i>{t2}{n && k !== "overview" ? <em>{n}</em> : null}</Link>)}
          </div>
          {view === "overview" ? (
            <>
              {have ? <ResultsSummary coacheeId={id} scores={wt.scores} gaps={wt.gaps} plans={plans} /> : (
                <div className="panel ins-empty"><h2>Start with one questionnaire</h2><p className="note">Nothing is in yet. A short questionnaire takes your coachee about five minutes in their app and gives you something real to talk about.</p>
                  <div className="row"><Link className="btn" href={`${self}?tab=insights&v=q`}>Choose a questionnaire</Link><Link className="btn ghost" href={`${self}?tab=insights&v=a`}>Add an assessment report</Link></div></div>
              )}
              {results.length ? (
                <div className="panel" id="share-results"><h2>Show results to the coachee</h2>
                  <p className="note">Pick the results this coachee can see in their own app, under My reports. You can withdraw a result at any time.</p>
                  <table className="t"><thead><tr><th>Assessment</th><th>Round</th><th>Date</th><th></th></tr></thead><tbody>
                    {results.map((r) => (
                      <tr key={r.id}><td>{resolved.get(r.assessmentId)?.name ?? r.assessmentId}</td><td>{r.label || "Result"}</td><td>{r.importedAt.toLocaleDateString("en-GB")}</td>
                        <td><form action={shareResultAction.bind(null, id, r.id, !r.sharedWithCoacheeAt)}><button className="btn ghost">{r.sharedWithCoacheeAt ? "Shared · Withdraw" : "Share with coachee"}</button></form></td></tr>
                    ))}
                  </tbody></table>
                </div>
              ) : null}
            </>
          ) : (
            <InsightsHub hasResults={view === "q" ? nQ > 0 : view === "a" ? nA > 0 : false} view={view as "q" | "a" | "f"} coacheeId={id} plugins={resolved} results={results} open={qdata.open} extraCustom={customOnes} slot={view === "q" ? <QuestionnairePanel coacheeId={id} data={qdata} /> : null} />
          )}
        </>
        ); })() : null}

      {tab === "progress" ? (
        <>
      {ckRows.length ? <ResultsTiles title="The three results from check-ins" r={experimentResults(ckRows, base?.measureLabel ?? null)} /> : null}
      {review ? <ReviewPanel coacheeId={id} review={review} evidence={evidence} goal={goal?.text ?? null} /> : null}
      <ChangeEvidence coacheeId={id} goal={goal?.text ?? null} baseline={base?.baseline ?? ""} measureLabel={base?.measureLabel ?? ""} reviewOn={base?.reviewOn ?? null} ratings={progress.ratings} evidence={evidence} />
      <details className="panel fold"><summary><b>Full progress detail</b><span className="note"> · ratings, activities and history</span></summary><ProgressPanel coacheeId={id} data={progress} /></details>
      {review ? <details className="panel fold"><summary><b>What the coachee sees and shares</b><span className="note"> · privacy</span></summary><PrivacyPanel review={review} /></details> : null}
        </>
      ) : null}

      {tab === "record" ? (
        <div className="panel">
          <h2>Everything on record</h2>
          <p className="note">Newest first.</p>
          {timeline.length ? <ol className="tl">{timeline.map((x, i) => <li key={i}><i /><div><span className="pill">{x.kind}</span><b>{x.title}</b>{x.detail ? <small>{x.detail}</small> : null}<em>{x.at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</em></div></li>)}</ol> : <div className="empty"><i>◷</i><b>Nothing yet</b><span>Sessions, results and notes appear here as they happen.</span></div>}
        </div>
      ) : null}
      {tab === "resources" ? (
        <>
          <div className="panel">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div><h2>Resources for {c.label}</h2><p className="note" style={{ margin: 0 }}>Found from the goal and themes. Share the good ones to their page.</p></div>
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
      <div className="cn-intro"><b>Their app = how {c.label ?? "your coachee"} gets in, and how you stay in touch between sessions.</b>
        <span>Do step 1 once. Steps 2 to 4 are optional, use them when you need them.</span></div>
      <div className="cn-tiles" role="tablist" aria-label="Connect">
        {PARTS.map(([k, t, hint]) => <Link key={k} href={`${self}?tab=connect&part=${k}`} className={`cn-t${part === k ? " on" : ""}`}><i>{CN_ICON[k]}</i><b>{t.replace(/^\d · /, "")}</b><span>{hint.split(". ")[0]!.replace(/\.$/, "")}.</span></Link>)}
      </div>
      {part === "start" ? (
        <>
      <div className="panel" style={{ marginTop: 16 }}>
        <h2>Coachee consent link</h2>
        <p className="lead">A private link so they can give or withdraw consent themselves.</p>
        {link ? <div className="alert" style={{ marginBottom: 12 }}>{emailed ? "Emailed. " : ""}Link (shown once, valid 14 days): <code>{`${process.env.APP_URL ?? ""}/consent/${link}`}</code></div> : null}
        <div className="row">
          <form action={startPairingAction.bind(null, id)}><button className="btn">Pair in person (QR)</button></form>
          <form action={createConsentLinkAction.bind(null, id)} className="row"><input name="email" type="email" aria-label="Email the link to (optional, not stored)" placeholder="Email it to (optional)" style={{ width: 220 }} /><button className="btn ghost">Create a consent link</button></form>
        </div>
        <p className="note">In person: they scan the QR and agree. Your screen updates at once.</p>
      </div>
      <div className="panel">
        <h2>Coachee&apos;s own page</h2>
        <p className="lead">Goals, experiments, notes and your approved feedback on their phone. Valid 90 days.</p>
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
        <p className="lead">Short messages in their coaching space. Not for urgent or crisis matters.</p>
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
        <p className="lead">You pick the parts. The coachee approves each one first. Valid 60 days.</p>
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
      <details className="panel ch-acc" open>
        <summary><b>Role</b><small>Makes examples specific to their job</small></summary>
        <form action={setJobAction.bind(null, id)} className="row">
          <input name="title" type="text" aria-label="Job title" placeholder="Job title" defaultValue={c.jobTitle ?? ""} style={{ width: 240 }} />
          <select name="level" aria-label="Job level" defaultValue={c.jobLevel ?? ""} style={{ width: 240 }}><option value="">Level not set</option>{JOB_LEVELS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          <button className="btn ghost">Save role</button>
        </form>
      </details>
      <details className="panel ch-acc">
        <summary><b>Invoice details</b><small>Optional</small></summary>
        <form action={setInvoicingEnabledAction.bind(null, id)} className="row" style={{ marginBottom: 12 }}>
          <label className="row" style={{ gap: 8 }}><input type="checkbox" name="enabled" defaultChecked={c.invoicingEnabled} /> {c.label ?? "This coachee"} pays directly: let them add their own invoice details in their app</label>
          <button className="btn ghost">Save</button>
        </form>
        <form action={saveInvoiceToAction.bind(null, id)}>
          <label className="f">Invoice to (person or company name)<input name="name" defaultValue={invoiceTo.name} style={{ width: "100%" }} /></label>
          <label className="f">Company details and address<textarea name="details" rows={3} defaultValue={invoiceTo.details} /></label>
          <label className="f">Invoice email<input name="email" type="email" defaultValue={invoiceTo.email} style={{ width: "100%" }} /></label>
          <label className="f">VAT or tax number<input name="tax" defaultValue={invoiceTo.tax} /></label>
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Save invoice details</button></div>
        </form>
      </details>
      <details className="panel ch-acc">
        <summary><b>Names the app will replace</b><small>Held encrypted, only you see them</small></summary>
        <table className="t"><thead><tr><th>Real name</th><th>Replaced with</th></tr></thead><tbody>
          {vault.map((v) => <tr key={v.label}><td>{v.value}</td><td>{v.label}</td></tr>)}
        </tbody></table>
        <form action={addName.bind(null, id)} className="row" style={{ marginTop: 12 }}>
          <select name="kind" aria-label="Type" style={{ width: 160 }}><option value="person">Person</option><option value="organisation">Company</option><option value="place">Place</option><option value="role">Job title</option><option value="other">Other</option></select>
          <input name="value" type="text" aria-label="Name" placeholder="Name to replace" style={{ width: 240 }} />
          <button className="btn ghost">Add</button>
        </form>
      </details>
      <details className="panel ch-acc danger">
        <summary><b>Delete this coachee</b><small>Removes everything. Cannot be undone</small></summary>
        <form action={deleteCoacheeAction.bind(null, id)} className="row">
          <input name="confirm" type="text" aria-label="Type DELETE" placeholder="Type DELETE" style={{ width: 180 }} />
          <button className="btn danger">Delete everything</button>
        </form>
      </details>
        </>
      ) : null}
    </Shell>
  );
}
