import { pendingSponsorRequest, SECTIONS } from "@/lib/sponsor/service";
import { nextSessionForCoachee } from "@/lib/schedule/service";
import { openRehearsal, standingStatus } from "@/lib/rehearsal/service";
import { respondSponsorRequestAction, stopSponsorSharingAction } from "@/app/actions/phase2";
import Avatar from "@/components/Avatar";
import PhotoPicker from "@/components/PhotoPicker";
import { photoOf } from "@/lib/photo/service";
import { savePhotoAction, removePhotoAction } from "@/app/actions/phase2";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { coacheeHome, myEvidence } from "@/lib/phase2/coachee-app";
import ResultsTiles from "@/components/ResultsTiles";
import MyExperiment from "@/components/MyExperiment";
import ChangeAtWork from "@/components/ChangeAtWork";
import { addNoteAction, checkInAction, deleteNoteAction, shareNoteAction } from "@/app/actions/phase2";
import PushToggle from "@/components/PushToggle";
import Chat from "@/components/Chat";
import { sharedResultsForCoachee } from "@/lib/phase2/shared-results";
import { receiptFor, requestStatus } from "@/lib/phase2/data-request";
import VoiceRecorder from "@/components/VoiceRecorder";
import Link from "next/link";
import BookCover from "@/components/BookCover";
import { lettersForCoachee, bookForCoachee } from "@/lib/phase2/letters";
import { milestonesFor } from "@/lib/phase2/milestones";
import ReportUpload from "@/components/ReportUpload";
import { myReports } from "@/lib/phase2/reports";
import { myInvoiceTo } from "@/lib/billings/service";
import { greetingName } from "@/lib/rehearsal/service";
import { addReportAction, reportSharedAction, deleteReportAction, saveMyProfileAction, saveMyInvoiceToAction, requestDataDeletionAction, cancelDataRequestAction } from "@/app/actions/phase2";
import { activitiesForCoachee, ratingsForCoachee } from "@/lib/progress/service";
import { Lines } from "@/components/charts";
import { completeActivityAction, rateGoalAction } from "@/app/actions/phase2";
import { threadForCoachee } from "@/lib/messages/service";
import { sendCoacheeMessageAction } from "@/app/actions/messages";
import { pendingForCoachee } from "@/lib/questionnaires/service";
import { getQuestionnaire } from "@/lib/questionnaires/defs";
import { resourcesForCoachee } from "@/lib/resources/service";
import { resourceAudience } from "@/lib/db/schema";
import { and, desc, eq, isNull } from "drizzle-orm";
import { openAccess } from "@/lib/phase2/coachee-app";
import { lastSessionFor, DIMENSIONS, HELPED, TRY_MORE } from "@/lib/feedback/service";
import { rateSessionAction } from "@/app/actions/phase2";
import { sessions } from "@/lib/db/schema";
import { notInArray } from "drizzle-orm";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return {
    title: "My coaching",
    robots: { index: false, follow: false },
    manifest: `/me/${token}/manifest.webmanifest`,
    icons: { apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "My coaching", statusBarStyle: "black-translucent" as const },
  };
}
export const dynamic = "force-dynamic";

/** The coachee's own page. Built for a phone. Add it to the home screen from the browser menu. */
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; welcome?: string; done?: string; tab?: string }> }) {
  const { token } = await params;
  const { error, welcome, done, tab: tabParam } = await searchParams;
  const h = await coacheeHome(getDb(), getCipher(), token);
  if (!h) {
    const gone = await receiptFor(getDb(), token).catch(() => null);
    if (gone) return <main className="wrap ca" style={{ maxWidth: 640 }}><div className="panel"><span className="eyebrow">Your data</span><h1>Your data has been deleted</h1><p className="lead">Your request was approved on {gone.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Everything held about you in this coaching space has been deleted. Nothing is left to open here.</p></div></main>;
  }
  if (!h) return <main className="wrap"><h1>This link is not valid any more</h1><p className="lead">Ask your coach for a new one.</p></main>;
  const myPhoto = (await openAccess(getDb(), token).then((o) => (o ? photoOf(getCipher(), o.coachee) : null)).catch(() => null));
  const thread = await threadForCoachee(getDb(), getCipher(), token);
  const pendingQs = await pendingForCoachee(getDb(), token);
  const nextSession = await nextSessionForCoachee(getDb(), token).catch(() => null);
  const rehearsalOffer = await openRehearsal(getDb(), token).catch(() => null);
  const standing = await standingStatus(getDb(), token).catch(() => null);
  const myChange = await myEvidence(getDb(), getCipher(), token);
  const sponsorAsk = await pendingSponsorRequest(getDb(), getCipher(), token).catch(() => null);
  const myRatings = await ratingsForCoachee(getDb(), token);
  const myActivities = await activitiesForCoachee(getDb(), token);
  const TABS = [["home", "Home", "◧"], ["journey", "My journey", "◈"], ["library", "Library", "▤"], ["practice", "Practice", "◉"], ["notes", "Notebook", "✎"], ["messages", "Messages", "✉"], ["reports", "My reports", "❖"], ["settings", "Settings", "⚙"], ["rate", "Rate a session", "★"]] as const;
  const lastSession = await lastSessionFor(getDb(), token).catch(() => null);
  const heldRows = await getDb().select({ id: sessions.id, layer: sessions.currentLayer, n: sessions.number }).from(sessions).where(and(eq(sessions.coacheeId, (await openAccess(getDb(), token))!.coachee.id), notInArray(sessions.status, ["planned", "briefed", "consented"]))).orderBy(desc(sessions.number)).catch(() => []);
  const tab = TABS.some(([k]) => k === tabParam) ? tabParam! : "home";
  const res = await resourcesForCoachee(getDb(), token);
  if (tab === "library" && res.length) { const o = await openAccess(getDb(), token); if (o) await getDb().update(resourceAudience).set({ viewedAt: new Date() }).where(and(eq(resourceAudience.coacheeId, o.coachee.id), eq(resourceAudience.state, "shared"), isNull(resourceAudience.viewedAt))); }
  const base = `/me/${token}`;
  const nextStep = pendingQs.length ? { t: "Answer a short questionnaire", d: "It takes a few minutes and shapes your next session.", href: `${base}?tab=home#todo`, b: "Start" }
    : h.nudges.length ? { t: "Something is waiting for you since your last session", d: h.nudges[0]!.text, href: `${base}?tab=home#todo`, b: "Open" }
    : res.length ? { t: `${res.length} resource${res.length > 1 ? "s" : ""} picked for you`, d: "Talks and reads chosen to help with your goal.", href: `${base}?tab=library`, b: "Explore" }
    : h.experiments.some((e) => e.status === "open") ? { t: "Your experiment this week", d: "Try it, then log what happened. It takes under a minute.", href: `${base}?tab=home#experiment`, b: "Open" }
    : { t: "Rate your confidence", d: "A quick rating now makes your progress visible later.", href: `${base}?tab=journey#goal`, b: "Rate" };
  const o2 = await openAccess(getDb(), token);
  const reqStatus = o2 ? requestStatus(o2.coachee) : null;
  const topics = h.notes.filter((n) => n.kind === "topic");
  const notes = h.notes.filter((n) => n.kind === "note");
  const reflections = h.notes.filter((n) => n.kind === "reflection");
  const history = h.notes.filter((n) => n.kind === "note" || n.kind === "reflection").sort((x, y) => y.at.getTime() - x.at.getTime());
  const tips = h.advice.filter((a) => a.kind === "tip");
  const replyFor = (id: string) => h.advice.find((a) => a.sourceNoteId === id);
  const myName = o2?.coachee.preferredName || greetingName(o2?.coachee.label) || "there";
  const greeting = () => { const hr = (new Date().getUTCHours() + 4) % 24; return hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening"; };
  const letters = await lettersForCoachee(getDb(), getCipher(), token).catch(() => ({ welcome: null, closing: null }));
  const book = await bookForCoachee(getDb(), token).catch(() => null);
  const miles = o2 ? await milestonesFor(getDb(), o2.coachee.id).catch(() => []) : [];
  const fresh = miles.filter((m) => m.at && Date.now() - m.at.getTime() < 14 * 86_400_000).sort((a, b) => b.at!.getTime() - a.at!.getTime())[0];
  const Letter = ({ text, kind }: { text: string; kind: string }) => <div className="panel ca-letter" style={{ gridColumn: "1 / -1" }}><span className="eyebrow">{kind === "welcome" ? "A welcome from your coach" : "A closing letter from your coach"}</span><p className="ca-hand">{text}</p><p className="ca-sign">{h.coachName}</p></div>;
  const fromCoach = await sharedResultsForCoachee(getDb(), token).catch(() => []);
  const myReportsList = await myReports(getDb(), token).catch(() => []);
  const myInv = await myInvoiceTo(getDb(), getCipher(), token).catch(() => ({ name: "", details: "", email: "", tax: "" }));
  return (
    <main className="wrap ca" style={{ maxWidth: 1180, ...(h.brand.colour ? ({ "--accent": h.brand.colour, "--accent-ink": "#ffffff" } as React.CSSProperties) : {}) }}>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {welcome ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>You are set up. Your consent is saved, and this is your coaching space.</div> : null}
      {done ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>{done === "report" ? "Saved. Your report is private until you release it." : done === "sponsor" ? "Saved. Your choice about sharing is in effect now." : done === "rated" ? "Thank you. Your feedback was sent without your name." : done === "data" ? "Your request was sent to your coach." : "Thank you. Your answers are with your coach."}</div> : null}
      <div className="ca-shell">
      <aside className="ca-side" aria-label="Sections">
        <div className="ca-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {h.brand.logo ? <img src={h.brand.logo} alt={h.brand.name ?? "Logo"} /> : <img src="/brand/huvoxa-logo.png" alt="huvoxa" />}
        </div>
        <nav>{TABS.filter(([k]) => k !== "rate").map(([k, t, ic]) => <Link key={k} href={`${base}?tab=${k}`} className={`ca-link${tab === k ? " on" : ""}`}><span aria-hidden="true">{ic}</span><span>{t}</span></Link>)}</nav>
        {h.brand.logo ? <div className="ca-powered">Powered by {/* eslint-disable-next-line @next/next/no-img-element */}<img src="/brand/huvoxa-logo.png" alt="huvoxa" /></div> : null}
      </aside>
      <div className="ca-main">
      {tab === "home" ? (
      <div className="ca-welcome">
        <div className="ca-welcome-text">
          <span className="eyebrow">{h.brand.name ?? "Huvoxa Coach"} · Private coaching library</span>
          <h1>{greeting()}{myName === "there" ? "" : `, ${myName}`}.</h1>
          <p className="lead">{h.brand.welcome ?? `Everything ${h.coachName} builds with you lives here: your goal, your sessions, your reading, your practice. It is yours alone.`}</p>
          <div className="ca-today">
            <span className="ca-today-k">Next for you</span>
            <b>{nextStep.t}</b><span className="ca-today-d">{nextStep.d}</span>
            <a className="btn" href={nextStep.href}>{nextStep.b}</a>
          </div>
        </div>
        <div className="ca-card" aria-label="Your membership">
          <div className="ca-card-top"><span>MEMBER</span><span>{heldRows.length} session{heldRows.length === 1 ? "" : "s"}</span></div>
          <div className="ca-card-name">{myName}</div>
          <div className="ca-card-row"><div><small>Your coach</small><b>{h.coachName}</b></div><div><small>Journey stage</small><b>{({ relationship: "Connect", insight: "Understand", change: "Try", transfer: "Embed" } as Record<string, string>)[heldRows[0]?.layer ?? ""] ?? "Getting started"}</b></div></div>
          <div className="ca-card-foot">{myPhoto ? null : null}Confidence now <b>{myRatings.at(-1)?.rating ?? "–"}/10</b></div>
        </div>
      </div>
      ) : <h1 className="ca-title">{TABS.find(([k]) => k === tab)?.[1]}</h1>}
      {tab === "home" ? (() => {
        const opens = h.experiments.filter((e) => e.status === "open").slice(0, 3);
        const canPractise = !!(standing?.enabled && standing.consented && standing.remaining > 0);
        return (
        <div className="panel ca-week">
          <span className="eyebrow">This week</span>
          <div className="ca-week-g">
            <div id="experiment" className="ca-wk" style={{ gridColumn: "1 / -1" }}><b>{opens.length > 1 ? "Your experiments" : "Your experiment"}</b>
              {opens.length ? opens.map((exp, i) => <div key={exp.id ?? i} style={i ? { marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--glass-edge, #0001)" } : undefined}><MyExperiment token={token} base={base} exp={exp} canPractise={canPractise} measureLabel={h.goal?.measureLabel} /></div>) : <p className="note">Your coach will agree an experiment with you next session.</p>}
            </div>
            <div className="ca-wk"><b>Reflect privately</b><p>A note to yourself. Private unless you choose to send it.</p><div className="row"><Link className="btn ghost" href={`${base}?tab=notes#notes`}>Open my notebook</Link></div></div>
          </div>
        </div>
        ); })() : null}
      {tab === "home" ? <ResultsTiles r={h.results} /> : null}
      {tab === "home" ? <ChangeAtWork token={token} rows={myChange} back="home" goal={h.goal?.text ?? null} /> : null}
      {tab === "home" ? (
        <div className="ca-stats">
          <div className="ca-stat"><span>{heldRows.length}</span><small>sessions so far</small></div>
          <div className="ca-stat"><span>{myRatings.at(-1)?.rating ?? "–"}</span><small>confidence now (of 10)</small></div>
          <div className="ca-stat"><span>{h.experiments.length}</span><small>experiments</small></div>
          <div className="ca-stat"><span>{standing?.enabled && standing.consented ? standing.remaining : "–"}</span><small>practices left this week</small></div>
        </div>
      ) : null}


      {tab === "home" ? (
        <>
      {fresh ? <div className="panel ca-celebrate" style={{ gridColumn: "1 / -1" }}><span className="ca-spark" aria-hidden="true">✦</span><div><span className="eyebrow">A moment to celebrate</span><h2 style={{ margin: "2px 0" }}>{fresh.title}</h2><p className="note" style={{ margin: 0 }}>{fresh.detail}</p></div></div> : null}
      {letters.welcome ? <Letter text={letters.welcome} kind="welcome" /> : null}
      {nextSession ? (
        <div className="panel"><span className="eyebrow">Next session</span><h2 style={{ margin: "4px 0" }}>{nextSession.startsAt.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: nextSession.timezone })}</h2>
          <p className="note" style={{ margin: "0 0 8px" }}>{nextSession.minutes} minutes{nextSession.place ? ` · ${nextSession.place}` : ""} · times shown in {nextSession.timezone.replace("_", " ")}</p>
          <a className="btn ghost" href={`/api/me/${token}/ics`}>Add to calendar</a>
        </div>
      ) : null}
      {lastSession && !lastSession.rated ? (
        <div className="panel ca-cta"><span className="eyebrow">Your voice</span><h2 style={{ margin: "4px 0" }}>Rate my last session</h2>
          <p className="note" style={{ margin: "0 0 8px" }}>Two minutes. Your rating is not linked to you. It is rewritten as developmental feedback for {h.coachName}, and only shared once three or more people have given feedback.</p>
          <Link className="btn" href={`${base}?tab=rate`}>Rate session {lastSession.number}</Link></div>
      ) : null}
      {standing?.enabled ? (
        <div className="panel ca-live"><span className="ca-pulse" aria-hidden="true" /><span className="eyebrow">Practice studio · Open now</span><h2 style={{ margin: "4px 0" }}>Sam is ready when you are</h2>
          <p className="note" style={{ margin: "0 0 8px" }}>Bring an idea, a presentation or a hard conversation and think it out loud. {standing.consented ? `${standing.remaining} practice${standing.remaining === 1 ? "" : "s"} left this week.` : "Takes a minute to set up the first time."}</p>
          <Link className="btn" href={`/me/${token}/practice`}>Enter the studio</Link></div>
      ) : null}
      {sponsorAsk?.request ? (
        <div className="panel" id="sharing"><span className="eyebrow">Your choice</span><h2>Your coach asks to share a progress report</h2>
          <p className="note">It would go to the person sponsoring your coaching. It never holds what you say in sessions, your notes, your assessments or your messages. You choose each part. Nothing is shared unless you tick it, and you can stop at any time.</p>
          <form action={respondSponsorRequestAction.bind(null, token, sponsorAsk.request.id)}>
            {SECTIONS.filter((x) => sponsorAsk.request!.sections.includes(x.key)).map((x) => (
              <label key={x.key} className="f" style={{ display: "block", margin: "10px 0" }}>
                <input type="checkbox" name="section" value={x.key} /> <b>{x.title}</b>
                <div className="note" style={{ marginLeft: 22 }}>{x.blurb}</div>
                <div style={{ marginLeft: 22, marginTop: 4 }}>
                  {x.key === "goal" ? <span>This would say: {sponsorAsk.preview.goal ?? "no goal yet"}</span> : null}
                  {x.key === "confidence" ? <span>This would show {sponsorAsk.preview.confidence.length} rating{sponsorAsk.preview.confidence.length === 1 ? "" : "s"}{sponsorAsk.preview.confidence.length ? `, latest ${sponsorAsk.preview.confidence[sponsorAsk.preview.confidence.length - 1]!.rating} out of 10` : ""}.</span> : null}
                  {x.key === "sessions" ? <span>This would say: {sponsorAsk.preview.sessionsHeld} sessions held.</span> : null}
                  {x.key === "experiments" ? <span>This would say: {sponsorAsk.preview.experiments.kept} kept, {sponsorAsk.preview.experiments.notKept} not kept, {sponsorAsk.preview.experiments.open} open.</span> : null}
                  {x.key === "activities" ? <span>This would say: {sponsorAsk.preview.activities.done} of {sponsorAsk.preview.activities.total} done.</span> : null}
                  {x.key === "themes" ? <span>Your coach wrote: &ldquo;{sponsorAsk.preview.themes ?? ""}&rdquo;</span> : null}
                </div>
              </label>
            ))}
            <div className="row"><button className="btn" name="decision" value="approve">Share the parts I ticked</button><button className="btn ghost" name="decision" value="decline">Do not share anything</button></div>
          </form>
        </div>
      ) : null}
      {sponsorAsk?.sharing.length ? (
        <div className="panel"><h2>What you are sharing</h2>
          <p className="note">A progress report is visible to your sponsor: {SECTIONS.filter((x) => sponsorAsk.sharing.some((l) => l.approved.includes(x.key))).map((x) => x.title.toLowerCase()).join(", ")}. It stops on its own after 60 days.</p>
          <form action={stopSponsorSharingAction.bind(null, token)}><button className="btn ghost">Stop sharing now</button></form>
        </div>
      ) : null}
<div id="todo">
      {pendingQs.length ? (
        <div className="panel"><h2>Please complete before your next session</h2>
          {pendingQs.map((q) => { const d = getQuestionnaire(q.questionnaireId); return d ? <p key={q.id} style={{ margin: "6px 0" }}><Link className="btn" href={`/me/${token}/q/${q.id}`}>{d.name}</Link> <span className="note">about {d.minutes} min</span></p> : null; })}
        </div>
      ) : null}
      {h.nudges.some((n) => n.kind !== "checkin") ? (
        <div className="panel"><h2>Since your last session</h2>
          {h.nudges.filter((n) => n.kind !== "checkin").map((n) => (
            <div key={n.id} className="card" style={{ marginBottom: 8 }}>
              <p style={{ margin: "0 0 8px" }}>{n.text}</p>
              {n.kind === "checkin" && n.commitmentId ? (
                <a className="btn" href="#experiment">Log what happened</a>
              ) : <a className="note" href={n.kind === "topic" ? `${base}?tab=practice#next` : `${base}?tab=notes#notes`}>{n.kind === "topic" ? "Add a topic" : "Write a note"}</a>}
            </div>
          ))}
        </div>
      ) : null}
</div>
        </>
      ) : null}

      {tab === "library" ? (
        <>
      <p className="ca-intro" style={{ gridColumn: "1 / -1" }}>Everything your coach shares with you: reading, talks and videos chosen for your goal, tips between sessions, recaps of each session, and activities to complete. Start with the shelf, then pick one thing to try this week.</p>
      <div className="ca-stats" style={{ gridColumn: "1 / -1" }}>
        <div className="ca-stat"><span>{res.length}</span><small>picked for you</small></div>
        <div className="ca-stat"><span>{tips.length}</span><small>tips from {h.coachName.split(" ")[0]}</small></div>
        <div className="ca-stat"><span>{h.feedback.length}</span><small>session recaps</small></div>
        <div className="ca-stat"><span>{myActivities.filter((a) => a.status !== "done").length}</span><small>activities to do</small></div>
      </div>
      {book ? <div className="panel ca-book" style={{ gridColumn: "1 / -1" }}>
        <BookCover title={book.title} author={book.author} isbn={book.isbn} />
        <div><span className="eyebrow">Book of the month, chosen by {h.coachName}</span><h2 style={{ margin: "4px 0" }}>{book.title}</h2><p className="note" style={{ margin: "0 0 8px" }}>by {book.author}</p>{book.why ? <p style={{ margin: 0 }}>{book.why}</p> : null}</div>
      </div> : null}
      <div className="panel"><h2>Your shelf, from {h.coachName}</h2>
        <p className="note">Your coach chose these, or approved them, because they connect to your goal. Even ten minutes with one of them, then one thing you try this week, beats a long reading list.</p>
        {res.length === 0 ? <p style={{ margin: 0 }}>Nothing here yet. When your coach shares a talk, article or video, it appears here.</p> : (
          <div className="grid">{res.map((r) => (
            <a key={r.id} href={r.url} target="_blank" rel="noopener noreferrer" className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <span className="pill">{r.kind === "video" ? "Watch" : r.kind === "podcast" ? "Listen" : "Read"}</span> <span className="note">{r.source}</span>
              <h3 style={{ margin: "8px 0 4px" }}>{r.title}</h3>
              {r.note ? <p className="note" style={{ margin: 0 }}>{r.note}</p> : null}
              {r.topic ? <p className="note" style={{ margin: "6px 0 0" }}>For: {r.topic}</p> : null}
            </a>))}</div>
        )}
      </div>
      {tips.length ? (
        <div className="panel"><h2>Tips from {h.coachName}</h2>
          {tips.map((t) => <div key={t.id} className="card" style={{ marginBottom: 8 }}><p style={{ margin: 0, whiteSpace: "pre-line" }}>{t.text}</p></div>)}
        </div>
      ) : null}
      <div className="panel"><h2>Feedback from my sessions</h2>
        {h.feedback.length ? h.feedback.map((f) => <div key={f.session} className="card" style={{ marginBottom: 8 }}><p className="note" style={{ margin: 0 }}>Session {f.session}</p><p style={{ whiteSpace: "pre-line" }}>{f.text}</p></div>) : <p className="note">After each session your coach can share a short summary here.</p>}
      </div>
      {myActivities.length ? (
        <div className="panel" id="activities"><h2>Activities from my coach</h2>
          {myActivities.map((a) => (
            <div key={a.id} className="card" style={{ marginBottom: 8 }}>
              <strong>{a.def!.title}</strong> <span className="note">about {a.def!.minutes} min{a.dueOn ? `, due ${a.dueOn.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}</span>
              <p style={{ margin: "6px 0" }}>{a.def!.instructions}</p>
              {a.status === "done" ? <span className="pill ok">Done</span> : (
                <form action={completeActivityAction.bind(null, token, a.id)}>
                  <label className="f" htmlFor={`r-${a.id}`}>{a.def!.reflect}</label>
                  <textarea id={`r-${a.id}`} name="reflection" rows={3} />
                  <div className="row" style={{ marginTop: 6 }}><button className="btn">Mark done and send to my coach</button></div>
                </form>
              )}
            </div>
          ))}
        </div>
      ) : null}
        </>
      ) : null}

      {tab === "journey" ? (
        <>
      <p className="ca-intro" style={{ gridColumn: "1 / -1" }}>Where you are, where you are heading, and how you are moving. Your goal and your confidence are the thread that runs through everything your coach does with you.</p>
      <div className="panel ca-journey" style={{ gridColumn: "1 / -1" }}><span className="eyebrow">My journey</span>
        <div className="ca-steps">{([["relationship", "Connect", "Building trust and clarity"], ["insight", "Understand", "Seeing what drives you"], ["change", "Try", "Experiments between sessions"], ["transfer", "Embed", "Making it last at work"]] as const).map(([k, t, d], i) => {
          const cur = heldRows[0]?.layer; const order = ["relationship", "insight", "change", "transfer"]; const state = !cur ? "todo" : order.indexOf(k) < order.indexOf(cur) ? "done" : k === cur ? "now" : "todo";
          return <div key={k} className={`ca-step ${state}`}><span className="ca-dot">{state === "done" ? "✓" : i + 1}</span><b>{t}</b><small>{d}</small></div>;
        })}</div>
      </div>
      <div className="panel half"><h2>My goal</h2>
        {h.goal ? <><p>{h.goal.text}</p><p className="note" style={{ margin: 0 }}>How I will know:<br />{h.goal.behaviour ? <>I will do: {h.goal.behaviour}<br /></> : null}{h.goal.perception ? <>Others will notice: {h.goal.perception}<br /></> : null}{h.goal.impact ? <>It will show in: {h.goal.impact}</> : null}</p></> : <p className="note">Your goal will appear here once you and your coach agree it. It comes from your first sessions together: what you want to change, how you will notice, and who else will see it.</p>}
        <p className="note" style={{ margin: "10px 0 0" }}><b>How to use it:</b> read it before each session, rate your confidence on the right, and tell your coach when it no longer fits.</p>
      </div>
      <div className="panel half" id="goal"><h2>How confident am I?</h2>
        <p className="note">How confident are you that you will reach your goal? 0 is not at all, 10 is certain. Rate it now and again every week or two.</p>
        {myRatings.length > 1 ? <Lines labels={myRatings.map((r) => r.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" }))} series={[{ name: "Confidence", values: myRatings.map((r) => r.rating) }]} max={10} /> : null}
        <form action={rateGoalAction.bind(null, token)} className="row">
          <select name="rating" aria-label="Confidence from 0 to 10" defaultValue={String(myRatings.at(-1)?.rating ?? 5)}>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}</option>)}</select>
          <button className="btn">Save</button>
        </form>
      </div>
      <div className="panel"><h2>My experiments</h2>
        <p className="note">An experiment is one small thing you try at work or at home between sessions. You and your coach agree it together, in the form <b>&ldquo;If this happens, I will do that.&rdquo;</b> You do not need to get it right. Trying it and telling us how it went is the point, and your coach starts the next session from what you tell them here.</p>
        {h.experiments.length ? <div className="stack">{h.experiments.map((e, i) => (
          <div key={e.id ?? i} className="card ca-exp">
            <MyExperiment token={token} base={base} measureLabel={h.goal?.measureLabel} exp={e} canPractise={!!(standing?.enabled && standing.consented && standing.remaining > 0)} />
          </div>))}</div> : <p className="note"><b>None yet.</b> Your coach will agree your first experiment with you in your next session. You can also bring an idea: add it as a topic under Next session.</p>}
      </div>
      <ChangeAtWork token={token} rows={myChange} back="journey" goal={h.goal?.text ?? null} />
      <div className="panel" style={{ gridColumn: "1 / -1" }}><h2>Milestones</h2><p className="note">Moments from your journey. Each one lights up when you reach it.</p>
        <div className="ca-miles">{miles.map((m) => <div key={m.key} className={`ca-mile${m.at ? " on" : ""}`}><span className="ca-mile-i" aria-hidden="true">{m.at ? "✦" : "○"}</span><b>{m.title}</b><small>{m.at ? m.at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : m.detail}</small></div>)}</div></div>
      {letters.closing ? <Letter text={letters.closing} kind="closing" /> : null}
      <div className="panel"><h2>My progress report</h2><p className="note">A beautiful summary of your journey so far: your goal, confidence, experiments and milestones. Open it and choose Save as PDF.</p><a className="btn" href={`${base}/report`} target="_blank" rel="noopener">Open my report</a></div>
      {lastSession ? <div className="panel ca-cta"><span className="eyebrow">Your voice</span><h2 style={{ margin: "4px 0" }}>Rate session {lastSession.number}</h2><p className="note" style={{ margin: "0 0 8px" }}>{lastSession.rated ? "Thank you, you have rated this session." : "Not linked to you. Rewritten as developmental feedback and shared with your coach only when three or more people have given feedback."}</p>{lastSession.rated ? null : <Link className="btn" href={`${base}?tab=rate`}>Rate it</Link>}</div> : null}
        </>
      ) : null}

      {tab === "practice" ? (
        <>
      <p className="ca-intro" style={{ gridColumn: "1 / -1" }}>Where learning turns into doing. Think out loud with Sam in the practice studio, reflect right after a meeting, and note what you want to bring to your next session.</p>
      <div className="ca-stats" style={{ gridColumn: "1 / -1" }}>
        <div className="ca-stat"><span>{standing?.enabled && standing.consented ? standing.remaining : "–"}</span><small>studio practices left</small></div>
        <div className="ca-stat"><span>{h.experiments.length}</span><small>experiments</small></div>
        <div className="ca-stat"><span>{reflections.length}</span><small>reflections</small></div>
        <div className="ca-stat"><span>{topics.length}</span><small>topics for next session</small></div>
      </div>
      {standing?.enabled ? (
        <div className="panel"><span className="eyebrow">Practice</span><h2 style={{ margin: "4px 0" }}>Practise a conversation</h2>
          <p className="note" style={{ margin: "0 0 8px" }}>{standing.consented ? `${standing.remaining} of ${standing.weekly} practices left this week.` : "Rehearse hard conversations out loud, any time."}</p>
          <Link className="btn" href={`/me/${token}/practice`}>Open</Link></div>
      ) : null}
      {rehearsalOffer ? (
        <div className="panel"><span className="eyebrow">Practice conversation</span><h2 style={{ margin: "4px 0" }}>Rehearse with {rehearsalOffer.personaName}</h2>
          <p className="note" style={{ margin: "0 0 8px" }}>Your coach set up a safe space to practise a hard conversation out loud. About {rehearsalOffer.maxMinutes} minutes.</p>
          <Link className="btn" href={`/me/${token}/rehearse/${rehearsalOffer.id}`}>Open</Link></div>
      ) : null}
      <div className="panel half" id="reflect"><h2>Reflect on a meeting</h2>
        <p className="note">Right after a meeting, say or write how it went and what you did. Your coach sees this and can reply. Describe your own approach. Please do not record the meeting or other people.</p>
        <form action={addNoteAction.bind(null, token)}>
          <input type="hidden" name="kind" value="reflection" />
          <label className="f" htmlFor="reflection">What happened, and what did you do?</label>
          <textarea id="reflection" name="text" rows={3} />
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Send to my coach</button></div>
        </form>
        <VoiceRecorder token={token} kind="reflection" label="Record a spoken reflection" />
        {reflections.map((n) => {
          const r = replyFor(n.id);
          return (
            <div key={n.id} className="card" style={{ marginTop: 8 }}>
              <p style={{ margin: 0, whiteSpace: "pre-line" }}>{n.text}</p>
              {r ? <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--line)" }}><p className="note" style={{ margin: 0 }}>Reply from {h.coachName}</p><p style={{ margin: 0, whiteSpace: "pre-line" }}>{r.text}</p></div> : <span className="pill">Sent to coach</span>}
            </div>
          );
        })}
      </div>
      <div className="panel half" id="next"><h2>For my next session</h2>
        <p className="note">Topics and questions you want to cover. Your coach sees these.</p>
        <form action={addNoteAction.bind(null, token)}>
          <input type="hidden" name="kind" value="topic" />
          <label className="f" htmlFor="topic">What do you want to bring?</label>
          <textarea id="topic" name="text" rows={3} />
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Add</button></div>
        </form>
        <ul className="clean" style={{ marginTop: 8 }}>{topics.map((n) => <li key={n.id}>{n.text} <form action={deleteNoteAction.bind(null, token, n.id)} style={{ display: "inline" }}><button className="btn ghost">Remove</button></form></li>)}</ul>
      </div>
        </>
      ) : null}

      {tab === "messages" ? (
        <>
      <p className="ca-intro" style={{ gridColumn: "1 / -1" }}>A direct line to your coach between sessions. You get a notification on your phone when {h.coachName} writes back, once you have turned reminders on in Settings.</p>
      <div id="messages" style={{ gridColumn: "1 / -1" }}>
        <Chat me="coachee" themName={h.coachName} messages={thread.map((m) => ({ id: m.id, from: m.from, text: m.text, at: m.at.toISOString(), read: m.read }))} action={sendCoacheeMessageAction.bind(null, token)} />
        <p className="note" style={{ marginTop: 10 }}>Not for emergencies. If you are in crisis, contact local emergency services. Turn on reminders in Settings to get a notification when {h.coachName} writes back.</p>
      </div>
        </>
      ) : null}

      {tab === "notes" ? (
        <>
      <p className="ca-intro" style={{ gridColumn: "1 / -1" }}>Your private notebook. Write or speak an idea, a question or something that happened. Nothing reaches your coach unless you choose to send it.</p>
      <div className="panel" id="notes"><h2>My notes</h2>
        <p className="note">An idea, a question, something that happened. Private by default.</p>
        <form action={addNoteAction.bind(null, token)}>
          <input type="hidden" name="kind" value="note" />
          <label className="f" htmlFor="note">Note</label>
          <textarea id="note" name="text" rows={3} />
          <label className="f"><input type="checkbox" name="share" /> Send this to my coach</label>
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Save</button></div>
        </form>
        <VoiceRecorder token={token} kind="note" label="Record a voice note" />
      </div>
      <div className="panel" id="history"><h2>My notebook history</h2>
        <p className="note">Everything you have written, newest first, so you can look back and see how your thinking has moved. Reflections stay here too, with any reply from {h.coachName}.</p>
        {history.length === 0 ? <p className="note" style={{ margin: 0 }}>Nothing yet. Your notes and reflections will collect here.</p> : history.map((n, i) => {
          const month = n.at.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Asia/Dubai" });
          const newMonth = i === 0 || month !== history[i - 1]!.at.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Asia/Dubai" });
          const r = n.kind === "reflection" ? replyFor(n.id) : undefined;
          return (
            <div key={n.id}>
              {newMonth ? <h3 className="ca-month">{month}</h3> : null}
              <div className="card" style={{ marginBottom: 8 }}>
                <div className="row" style={{ marginBottom: 6 }}><span className="pill">{n.kind === "reflection" ? "Reflection" : "Note"}</span><span className="note">{n.at.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dubai" })}</span><span className="pill">{n.shared ? "Sent to coach" : "Private"}</span></div>
                <p style={{ margin: 0, whiteSpace: "pre-line" }}>{n.text}</p>
                {r ? <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--line)" }}><p className="note" style={{ margin: 0 }}>Reply from {h.coachName}</p><p style={{ margin: 0, whiteSpace: "pre-line" }}>{r.text}</p></div> : null}
                {n.kind === "note" ? <div className="row" style={{ marginTop: 8 }}>{n.shared ? null : <form action={shareNoteAction.bind(null, token, n.id)}><button className="btn ghost">Send to coach</button></form>}<form action={deleteNoteAction.bind(null, token, n.id)}><button className="btn ghost">Delete</button></form></div> : null}
              </div>
            </div>
          );
        })}
      </div>
      <p className="note">Your coach cannot see private notes. You can ask your coach to delete everything about you at any time.</p>
        </>
      ) : null}
      {tab === "reports" ? (
        <>
      <p className="ca-intro" style={{ gridColumn: "1 / -1" }}>Everything {h.coachName} shares with you from your assessments appears here, and you can add other reports of your own. Your own reports stay private until you release one to {h.coachName}.</p>
      {fromCoach.length ? (
        <div className="panel" style={{ gridColumn: "1 / -1" }}><span className="eyebrow">What to take from this</span><h2 style={{ margin: "4px 0 8px" }}>{tips[0] ? "From your coach" : "Start here"}</h2>
          {tips[0] ? <p style={{ whiteSpace: "pre-line", margin: "0 0 10px" }}>{tips[0].text}</p> : <p className="note" style={{ margin: "0 0 10px" }}>Your coach will add a short note on what these results mean for you. Until then, read the numbers below as questions, not verdicts.</p>}
          {(() => { let top: { n: string; v: number; from: string } | null = null, best = -1; for (const r of fromCoach) for (const x of r.scales) { const f = x.score / (x.max || 100); if (f > best) { best = f; top = { n: x.name, v: x.score, from: r.name }; } } return top ? <p className="note" style={{ margin: "0 0 10px" }}>Where to start looking: your highest shared result is <b>{top.n}</b> ({top.v}) in {top.from.replace(/^.*\(([^)]+)\)$/, "$1")}. Your coach chose which results to share with you.</p> : null; })()}
          <div className="say"><b>Something to reflect on</b><br />{h.goal ? <>Where does this show up when you work on &ldquo;{h.goal.text}&rdquo;?</> : "Where does this show up in how you work with other people?"}</div>
          <div className="row" style={{ marginTop: 10 }}><Link className="btn" href={`${base}?tab=home`}>Link it to my experiment</Link><Link className="btn ghost" href={`${base}?tab=notes#notes`}>Write a reflection</Link></div>
        </div>
      ) : null}
      <div className="panel" style={{ gridColumn: "1 / -1" }}><span className="eyebrow">From {h.coachName}</span><h2 style={{ margin: "4px 0 8px" }}>The numbers, for reference</h2>
        {fromCoach.length === 0 ? <p className="note" style={{ margin: 0 }}>Nothing yet. When {h.coachName} shares an assessment result with you, it will appear here.</p> : fromCoach.map((r) => (
          <div key={r.id} className="card" style={{ marginBottom: 8 }}>
            <div className="row" style={{ justifyContent: "space-between" }}><b>{r.name}</b><span className="note">{r.label ? `${r.label} · ` : ""}{r.at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dubai" })}</span></div>
            <div style={{ marginTop: 8 }}>{r.scales.map((x) => (
              <div key={x.name} className="ca-bar"><span>{x.name}</span><div><i style={{ width: `${Math.max(2, Math.min(100, (x.score / (x.max || 100)) * 100))}%` }} /></div><b>{x.score}</b></div>
            ))}</div>
          </div>
        ))}
      </div>
      <div className="panel half"><h2>Add another report</h2><p className="note">Have a report from somewhere else that you would like to share, such as a personality or 360 report from earlier work? Add it here. PDF only. The text is read on your device and the file itself is not uploaded.</p><ReportUpload action={addReportAction.bind(null, token)} /></div>
      <div className="panel half"><h2>My own reports</h2>
        {myReportsList.length === 0 ? <p className="note" style={{ margin: 0 }}>Nothing yet.</p> : myReportsList.map((r) => (
          <div key={r.id} className="card" style={{ marginBottom: 8 }}>
            <b>{r.title}</b> <span className="note">{r.at.toLocaleDateString("en-GB")}</span>
            <div className="row" style={{ marginTop: 6 }}>
              <span className="pill">{r.shared ? "Released to my coach" : "Private"}</span>
              <form action={reportSharedAction.bind(null, token, r.id, !r.shared)}><button className="btn ghost">{r.shared ? "Withdraw" : "Release to my coach"}</button></form>
              <form action={deleteReportAction.bind(null, token, r.id)}><button className="btn ghost">Delete</button></form>
            </div>
          </div>
        ))}
      </div>
        </>
      ) : null}

      {tab === "settings" ? (
        <>
      <p className="ca-intro" style={{ gridColumn: "1 / -1" }}>Your details, how you want to be reminded, and how to keep the app on your phone. Change anything here at any time.</p>
      <div className="panel half"><h2>About you</h2>
        <div className="row" style={{ gap: 14, marginBottom: 10 }}><Avatar photo={myPhoto} label="Me" size={64} /><PhotoPicker save={savePhotoAction.bind(null, token)} remove={removePhotoAction.bind(null, token)} hasPhoto={!!myPhoto} /></div>
        <form action={saveMyProfileAction.bind(null, token)}>
          <label className="f">What should we call you?<input name="preferredName" defaultValue={o2?.coachee.preferredName ?? ""} maxLength={40} placeholder={myName} /></label>
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Save</button></div>
        </form>
      </div>
      <div className="panel half"><h2>Invoice details</h2>
        <p className="note">Only if someone is paying for your coaching and needs an invoice. Your coach uses these on invoices to you or your company. Leave empty if you do not need invoices.</p>
        <form action={saveMyInvoiceToAction.bind(null, token)}>
          <label className="f">Invoice to (your name or company)<input name="name" defaultValue={myInv.name} style={{ width: "100%" }} /></label>
          <label className="f">Company details and address<textarea name="details" rows={3} defaultValue={myInv.details} /></label>
          <label className="f">Invoice email<input name="email" type="email" defaultValue={myInv.email} style={{ width: "100%" }} /></label>
          <label className="f">VAT or tax number<input name="tax" defaultValue={myInv.tax} /></label>
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Save invoice details</button></div>
        </form>
      </div>
      <div className="panel half"><h2>Reminders</h2>
        <p className="note">Notifications on your phone, like a chat app: a gentle nudge for your experiments and sessions, and a notice when your coach writes to you. Nothing private ever shows on your lock screen. Turn it on or off here at any time.</p>
        <PushToggle token={token} publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} bare />
      </div>
      <div className="panel half" id="data"><h2>Your data</h2>
        <p className="note">You can ask {h.coachName} to delete everything held about you. Your private notes and private reports are never visible to your coach.</p>
        {reqStatus ? (
          <>
            <ol className="ca-track" aria-label="Request status">
              <li className="done"><b>Requested</b><small>{o2?.coachee.deletionRequestedAt ? o2.coachee.deletionRequestedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dubai" }) : ""}</small></li>
              <li className={reqStatus === "in_progress" ? "done" : ""}><b>In progress</b><small>{h.coachName} is on it</small></li>
              <li><b>Approved</b><small>Everything deleted</small></li>
            </ol>
            <p className="note">{reqStatus === "in_progress" ? `${h.coachName} has seen your request and is working on it.` : `Your request has been sent to ${h.coachName}.`} You will see Approved here once it is done.</p>
            <form action={cancelDataRequestAction.bind(null, token)}><button className="btn ghost">Cancel my request</button></form>
          </>
        ) : (
          <form action={requestDataDeletionAction.bind(null, token)}><button className="btn ghost">Request deletion of my data</button><p className="note" style={{ marginTop: 8 }}>This sends a request to {h.coachName}. Nothing is deleted until they approve it, and you can cancel before then.</p></form>
        )}
      </div>
      <div className="panel" style={{ gridColumn: "1 / -1" }}><h2>Download as an app on your phone</h2>
        <p className="note">Put this page on your home screen so it opens like an app, with its own icon. It also lets notifications reach you.</p>
        <div className="ca-install">
          <div><span className="eyebrow">iPhone (Safari)</span>
            <ol><li>Open your link in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (the square with an arrow).</li><li>Scroll and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open it from your home screen, then turn on reminders above.</li></ol></div>
          <div><span className="eyebrow">Samsung and other Android</span>
            <ol><li>Open your link in <b>Samsung Internet</b> or <b>Chrome</b>.</li><li>Tap the menu: <b>&#8801;</b> in Samsung Internet, <b>&#8942;</b> in Chrome.</li><li>Tap <b>Add page to</b> and choose <b>Home screen</b> (Samsung Internet), or <b>Install app</b> (Chrome).</li><li>Tap <b>Install</b> or <b>Add</b>, then open it from your home screen.</li></ol></div>
        </div>
        <p className="note">Your coach can send you a new link at any time if you change phone.</p></div>
        </>
      ) : null}

      {tab === "rate" ? (
        <div className="panel" id="rate"><h2>Rate my last session</h2>
          {!lastSession ? <p className="note">When you have had a session, you can rate it here.</p> : lastSession.rated ? <p>Thank you. You have rated session {lastSession.number}.</p> : (
            <form action={rateSessionAction.bind(null, token)}>
              <div className="insight" style={{ marginBottom: 12 }}><div className="ico">i</div><div><b>This is not linked to you.</b><div className="why">Your rating is stored without your name. It is rewritten as developmental feedback for {h.coachName}, and nothing is shown until three or more people have given feedback.</div></div></div>
              {DIMENSIONS.map((d) => (
                <div key={d.key} style={{ margin: "12px 0" }}><div className="f">{d.label}</div>
                  <div className="row">{[1, 2, 3, 4, 5].map((n) => <label key={n} className="pill" style={{ cursor: "pointer" }}><input type="radio" name={d.key} value={n} required /> {n}</label>)}<span className="note">1 low, 5 high</span></div></div>
              ))}
              <div className="f" style={{ marginTop: 14 }}>What helped most? (tick any)</div>
              <div className="row">{HELPED.map((x) => <label key={x} className="pill" style={{ cursor: "pointer" }}><input type="checkbox" name="helped" value={x} /> {x}</label>)}</div>
              <div className="f" style={{ marginTop: 14 }}>What would you like more of?</div>
              <div className="row">{TRY_MORE.map((x) => <label key={x} className="pill" style={{ cursor: "pointer" }}><input type="checkbox" name="tryMore" value={x} /> {x}</label>)}</div>
              <label className="f" htmlFor="comment" style={{ marginTop: 14 }}>Anything else you would like {h.coachName} to hear? (optional)</label>
              <textarea id="comment" name="comment" rows={4} maxLength={1500} />
              <p className="note">Please do not use names. Your words are never shown as you wrote them. An AI rewrites all comments together as developmental feedback.</p>
              <div className="row" style={{ marginTop: 14 }}><button className="btn">Send anonymously</button></div>
            </form>
          )}
        </div>
      ) : null}
      </div>
      </div>
      {h.brand.logo ? <div className="ca-powered ca-powered-foot">Powered by {/* eslint-disable-next-line @next/next/no-img-element */}<img src="/brand/huvoxa-logo.png" alt="huvoxa" /></div> : null}
    </main>
  );
}