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
import { coacheeHome } from "@/lib/phase2/coachee-app";
import { addNoteAction, checkInAction, deleteNoteAction, shareNoteAction } from "@/app/actions/phase2";
import PushToggle from "@/components/PushToggle";
import VoiceRecorder from "@/components/VoiceRecorder";
import Link from "next/link";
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
  if (!h) return <main className="wrap"><h1>This link is not valid any more</h1><p className="lead">Ask your coach for a new one.</p></main>;
  const myPhoto = (await openAccess(getDb(), token).then((o) => (o ? photoOf(getCipher(), o.coachee) : null)).catch(() => null));
  const thread = await threadForCoachee(getDb(), getCipher(), token);
  const pendingQs = await pendingForCoachee(getDb(), token);
  const nextSession = await nextSessionForCoachee(getDb(), token).catch(() => null);
  const rehearsalOffer = await openRehearsal(getDb(), token).catch(() => null);
  const standing = await standingStatus(getDb(), token).catch(() => null);
  const sponsorAsk = await pendingSponsorRequest(getDb(), getCipher(), token).catch(() => null);
  const myRatings = await ratingsForCoachee(getDb(), token);
  const myActivities = await activitiesForCoachee(getDb(), token);
  const TABS = [["home", "Home", "◧"], ["learn", "Learn", "▤"], ["practice", "Practice", "◉"], ["messages", "Messages", "✉"], ["notes", "Notes", "✎"], ["rate", "Rate my session", "★"]] as const;
  const lastSession = await lastSessionFor(getDb(), token).catch(() => null);
  const heldRows = await getDb().select({ id: sessions.id, layer: sessions.currentLayer, n: sessions.number }).from(sessions).where(and(eq(sessions.coacheeId, (await openAccess(getDb(), token))!.coachee.id), notInArray(sessions.status, ["planned", "briefed", "consented"]))).orderBy(desc(sessions.number)).catch(() => []);
  const tab = TABS.some(([k]) => k === tabParam) ? tabParam! : "home";
  const res = await resourcesForCoachee(getDb(), token);
  if (tab === "learn" && res.length) { const o = await openAccess(getDb(), token); if (o) await getDb().update(resourceAudience).set({ viewedAt: new Date() }).where(and(eq(resourceAudience.coacheeId, o.coachee.id), eq(resourceAudience.state, "shared"), isNull(resourceAudience.viewedAt))); }
  const base = `/me/${token}`;
  const nextStep = pendingQs.length ? { t: "Answer a short questionnaire", d: "It takes a few minutes and shapes your next session.", href: `${base}?tab=home#todo`, b: "Start" }
    : h.nudges.length ? { t: "Something is waiting for you since your last session", d: h.nudges[0]!.text, href: `${base}?tab=home#todo`, b: "Open" }
    : res.length ? { t: `${res.length} resource${res.length > 1 ? "s" : ""} picked for you`, d: "Talks and reads chosen to help with your goal.", href: `${base}?tab=learn`, b: "Explore" }
    : { t: "Rate your confidence", d: "A quick rating now makes your progress visible later.", href: `${base}?tab=home#goal`, b: "Rate" };
  const topics = h.notes.filter((n) => n.kind === "topic");
  const notes = h.notes.filter((n) => n.kind === "note");
  const reflections = h.notes.filter((n) => n.kind === "reflection");
  const tips = h.advice.filter((a) => a.kind === "tip");
  const replyFor = (id: string) => h.advice.find((a) => a.sourceNoteId === id);
  return (
    <main className="wrap ca" style={{ maxWidth: 1180, ...(h.brand.colour ? ({ "--accent": h.brand.colour, "--accent-ink": "#ffffff" } as React.CSSProperties) : {}) }}>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {welcome ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>You are set up. Your consent is saved, and this is your coaching space.</div> : null}
      {done ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>{done === "sponsor" ? "Saved. Your choice about sharing is in effect now." : done === "rated" ? "Thank you. Your feedback was sent without your name." : "Thank you. Your answers are with your coach."}</div> : null}
      <div className="ca-shell">
      <aside className="ca-side" aria-label="Sections">
        <div className="ca-me"><Avatar photo={myPhoto} label="Me" size={56} /><div><b>{h.brand.name ?? "Huvoxa Coach"}</b><div className="note">with {h.coachName}</div></div></div>
        <nav>{TABS.map(([k, t, ic]) => <Link key={k} href={`${base}?tab=${k}`} className={`ca-link${tab === k ? " on" : ""}`}><span aria-hidden="true">{ic}</span><span>{t}</span></Link>)}</nav>
        <div className="ca-photo"><PhotoPicker save={savePhotoAction.bind(null, token)} remove={removePhotoAction.bind(null, token)} hasPhoto={!!myPhoto} /></div>
      </aside>
      <div className="ca-main">
      {tab === "home" ? (
      <div className="hero ca-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {h.brand.logo ? <img src={h.brand.logo} alt={h.brand.name ?? "Logo"} style={{ maxWidth: 200, maxHeight: 70, display: "block", marginBottom: 8 }} /> : null}
        <span className="eyebrow">{h.brand.name ?? "Huvoxa Coach"}</span>
        <h1>Your coaching space</h1>
        <p className="lead" style={{ maxWidth: "52ch" }}>{h.brand.welcome ?? `With ${h.coachName}. This is where you turn conversations into change. Your notes stay private unless you send them.`}</p>
        <div className="insight" style={{ background: "rgba(255,255,255,.1)", borderColor: "rgba(255,255,255,.2)", marginBottom: 0 }}>
          <div className="ico" style={{ background: "var(--aqua)", color: "#04302c" }}>→</div>
          <div style={{ flex: 1 }}><b>{nextStep.t}</b><div className="why" style={{ color: "rgba(238,250,248,.8)" }}>{nextStep.d}</div></div>
          <a className="btn" href={nextStep.href}>{nextStep.b}</a>
        </div>
      </div>
      ) : <h1 className="ca-title">{TABS.find(([k]) => k === tab)?.[1]}</h1>}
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
      {nextSession ? (
        <div className="panel"><span className="eyebrow">Next session</span><h2 style={{ margin: "4px 0" }}>{nextSession.startsAt.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: nextSession.timezone })}</h2>
          <p className="note" style={{ margin: "0 0 8px" }}>{nextSession.minutes} minutes{nextSession.place ? ` · ${nextSession.place}` : ""} · times shown in {nextSession.timezone.replace("_", " ")}</p>
          <a className="btn ghost" href={`/api/me/${token}/ics`}>Add to calendar</a>
        </div>
      ) : null}
      <div className="panel ca-journey" style={{ gridColumn: "1 / -1" }}><span className="eyebrow">My journey</span>
        <div className="ca-steps">{([["relationship", "Connect", "Building trust and clarity"], ["insight", "Understand", "Seeing what drives you"], ["change", "Try", "Experiments between sessions"], ["transfer", "Embed", "Making it last at work"]] as const).map(([k, t, d], i) => {
          const cur = heldRows[0]?.layer; const order = ["relationship", "insight", "change", "transfer"]; const state = !cur ? "todo" : order.indexOf(k) < order.indexOf(cur) ? "done" : k === cur ? "now" : "todo";
          return <div key={k} className={`ca-step ${state}`}><span className="ca-dot">{state === "done" ? "✓" : i + 1}</span><b>{t}</b><small>{d}</small></div>;
        })}</div>
      </div>
      {lastSession && !lastSession.rated ? (
        <div className="panel ca-cta"><span className="eyebrow">Your voice</span><h2 style={{ margin: "4px 0" }}>Rate my last session</h2>
          <p className="note" style={{ margin: "0 0 8px" }}>Two minutes. Your rating is not linked to you. It is rewritten as developmental feedback for {h.coachName}, and only shared once three or more people have given feedback.</p>
          <Link className="btn" href={`${base}?tab=rate`}>Rate session {lastSession.number}</Link></div>
      ) : null}
      {standing?.enabled ? (
        <div className="panel"><span className="eyebrow">Practice studio</span><h2 style={{ margin: "4px 0" }}>Think it out loud with Sam</h2>
          <p className="note" style={{ margin: "0 0 8px" }}>Bring an idea, a presentation or a hard conversation. Get feedback, advice or a mirror.</p>
          <Link className="btn" href={`/me/${token}/practice`}>Open the studio</Link></div>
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
      {h.nudges.length ? (
        <div className="panel"><h2>Since your last session</h2>
          {h.nudges.map((n) => (
            <div key={n.id} className="card" style={{ marginBottom: 8 }}>
              <p style={{ margin: "0 0 8px" }}>{n.text}</p>
              {n.kind === "checkin" && n.commitmentId ? (
                <div className="row">
                  <form action={checkInAction.bind(null, token, n.commitmentId, "tried")}><button className="btn">I tried it</button></form>
                  <form action={checkInAction.bind(null, token, n.commitmentId, "hard")}><button className="btn ghost">It was hard</button></form>
                  <form action={checkInAction.bind(null, token, n.commitmentId, "not_yet")}><button className="btn ghost">Not yet</button></form>
                </div>
              ) : <a className="note" href={n.kind === "topic" ? `${base}?tab=practice#next` : `${base}?tab=notes#notes`}>{n.kind === "topic" ? "Add a topic" : "Write a note"}</a>}
            </div>
          ))}
        </div>
      ) : null}
</div>
          <div className="panel"><span className="eyebrow">Why this matters</span><p style={{ margin: 0 }}>People who write down a clear goal and check in on it regularly are far more likely to reach it. Your goal and your confidence rating are the spine of everything else here.</p></div>
      <div className="panel"><h2>My goal</h2>
        {h.goal ? <><p>{h.goal.text}</p><p className="note" style={{ margin: 0 }}>How I will know:<br />{h.goal.behaviour ? <>I will do: {h.goal.behaviour}<br /></> : null}{h.goal.perception ? <>Others will notice: {h.goal.perception}<br /></> : null}{h.goal.impact ? <>It will show in: {h.goal.impact}</> : null}</p></> : <p className="note">Your goal will appear here once you and your coach agree it.</p>}
      </div>
      <div className="panel" id="goal"><h2>How confident am I?</h2>
        <p className="note">How confident are you that you will reach your goal? 0 is not at all, 10 is certain. Rate it now and again every week or two.</p>
        {myRatings.length > 1 ? <Lines labels={myRatings.map((r) => r.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" }))} series={[{ name: "Confidence", values: myRatings.map((r) => r.rating) }]} max={10} /> : null}
        <form action={rateGoalAction.bind(null, token)} className="row">
          <select name="rating" aria-label="Confidence from 0 to 10" defaultValue={String(myRatings.at(-1)?.rating ?? 5)}>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}</option>)}</select>
          <button className="btn">Save</button>
        </form>
      </div>
        </>
      ) : null}

      {tab === "learn" ? (
        <>
      <div className="ca-stats" style={{ gridColumn: "1 / -1" }}>
        <div className="ca-stat"><span>{res.length}</span><small>picked for you</small></div>
        <div className="ca-stat"><span>{tips.length}</span><small>tips from {h.coachName.split(" ")[0]}</small></div>
        <div className="ca-stat"><span>{h.feedback.length}</span><small>session recaps</small></div>
        <div className="ca-stat"><span>{myActivities.filter((a) => a.status !== "done").length}</span><small>activities to do</small></div>
      </div>
      <div className="panel"><h2>Picked for you</h2>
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

      {tab === "practice" ? (
        <>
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
          <div className="panel"><span className="eyebrow">Why this matters</span><p style={{ margin: 0 }}>Change happens between sessions, in small tries. Run an experiment, then reflect on what happened. Reflection is what turns an experience into learning.</p></div>
      <div className="panel"><h2>My experiments</h2>
        {h.experiments.length ? <ul className="clean">{h.experiments.map((e, i) => <li key={i}>If {e.trigger}, I will {e.action}.{e.lastCheckin ? <span className="pill"> {e.lastCheckin === "not_yet" ? "not yet" : e.lastCheckin}</span> : null}{e.fallback ? <span className="note"> If that is hard: {e.fallback}.</span> : null}</li>)}</ul> : <p className="note">None yet.</p>}
      </div>
      <div className="panel" id="reflect"><h2>Reflect on a meeting</h2>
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
      <div className="panel" id="next"><h2>For my next session</h2>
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
      <div className="panel" id="messages">
        <h2>Messages with {h.coachName}</h2>
        {thread.length ? <div className="chat" aria-label="Conversation">{thread.map((m) => <div key={m.id} className={`bubble ${m.from === "coach" ? "them" : "me"}`}>{m.text}<small>{m.from === "coach" ? h.coachName : "You"}</small></div>)}</div> : <p className="note">No messages yet. Say hello, or ask something small.</p>}
        <form action={sendCoacheeMessageAction.bind(null, token)}>
          <label className="f" htmlFor="msg">Write a message</label><textarea id="msg" name="text" rows={3} maxLength={2000} required />
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Send</button></div>
        </form>
        <p className="note">Not for emergencies. If you are in crisis, contact local emergency services.</p>
      </div>
        </>
      ) : null}

      {tab === "notes" ? (
        <>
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
        {notes.map((n) => (
          <div key={n.id} className="card" style={{ marginTop: 8 }}>
            <p style={{ margin: 0, whiteSpace: "pre-line" }}>{n.text}</p>
            <div className="row" style={{ marginTop: 6 }}>
              <span className="pill">{n.shared ? "Sent to coach" : "Private"}</span>
              {n.shared ? null : <form action={shareNoteAction.bind(null, token, n.id)}><button className="btn ghost">Send to coach</button></form>}
              <form action={deleteNoteAction.bind(null, token, n.id)}><button className="btn ghost">Delete</button></form>
            </div>
          </div>
        ))}
      </div>
      <p className="note">Your coach cannot see private notes. You can ask your coach to delete everything about you at any time.</p>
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
      <PushToggle token={token} publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
    </main>
  );
}