import { PdfImport } from "@/components/PdfImport";
import { threadForCoach } from "@/lib/messages/service";
import { contactsConfigured, getContacts } from "@/lib/contacts/store";
import { removeContactAction, saveContactAction, sendCoachMessageAction } from "@/app/actions/messages";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { assessmentResults, goals, sessions } from "@/lib/db/schema";
import { requireOwnCoachee } from "@/lib/security/access";
import { getCipher } from "@/lib/security/crypto";
import { loadVault } from "@/lib/privacy/vault";
import { highlights, listAssessments } from "@/lib/assessments/registry";
import { listCustom, resolveAssessment } from "@/lib/library/assessments";
import { hasLicence } from "@/lib/assessments/import";
import ProgressPanel from "@/components/ProgressPanel";
import { activitiesForCoach, listGoalRatings } from "@/lib/progress/service";
import { listRounds } from "@/lib/hds360/service";
import { commitments as commitmentsTable } from "@/lib/db/schema";
import QuestionnairePanel from "@/components/QuestionnairePanel";
import { listForCoach } from "@/lib/questionnaires/service";
import { sharedFromCoachee } from "@/lib/phase2/coachee-app";
import { listAdvice } from "@/lib/phase2/between";
import { draftReplyAction, saveAdviceAction, createCoacheeLinkAction, createConsentLinkAction, revokeCoacheeLinkAction, startPairingAction, createSponsorLinkAction, revokeSponsorLinksAction } from "@/app/actions/phase2";
import { listModels } from "@/lib/model/custom-models";
import { COACHING_TYPES, getType } from "@/lib/model/coaching-types";
import { setCoachingTypeAction, setCoachingModelAction, addName, createSessionAction, deleteCoacheeAction, importAssessmentAction, saveGoal, setMilestones } from "@/app/actions/coachee";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; link?: string; app?: string; sponsor?: string; emailed?: string }> }) {
  const { id } = await params;
  const { error, link, app, sponsor, emailed } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const c = await requireOwnCoachee(db, actor, id);
  const vault = await loadVault(db, getCipher(), id);
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const results = await db.select().from(assessmentResults).where(eq(assessmentResults.coacheeId, id)).orderBy(desc(assessmentResults.importedAt));
  const sess = await db.select().from(sessions).where(eq(sessions.coacheeId, id)).orderBy(desc(sessions.number));
  const fromCoachee = await sharedFromCoachee(db, getCipher(), actor, id);
  const advice = await listAdvice(db, getCipher(), actor, id);
  const licensed = new Map<string, boolean>();
  const allAssessments = [...listAssessments(), ...(await listCustom(db, actor.userId))];
  const resolved = new Map(allAssessments.map((a) => [a.id, a]));
  for (const a of allAssessments) licensed.set(a.id, await hasLicence(db, actor.userId, a.id));

  const models = await listModels(db, actor.userId);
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
  return (
    <Shell name={name}>
      <h1>{c.label}</h1>
      {error ? <div className="alert bad" role="alert" style={{ marginTop: 12 }}>{error}</div> : null}

      {c.deletionRequestedAt ? <div className="alert" role="alert" style={{ marginTop: 12 }}>This coachee has asked for everything held about them to be deleted. Use "Delete everything" at the bottom of this page.</div> : null}
      {c.supervisorShareDeclinedAt ? <p className="note">This coachee has said no to supervision sharing.</p> : null}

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
        <h2>Sponsor view</h2>
        <p className="lead">A read-only page for the person sponsoring the coaching. It shows the goal, confidence over time and counts of sessions, experiments and activities. No session content, notes or assessments. Valid 60 days.</p>
        {sponsor ? <div className="alert" style={{ marginBottom: 12 }}>{emailed ? "Emailed. " : ""}Link (shown once): <code>{`${process.env.APP_URL ?? ""}/s/${sponsor}`}</code></div> : null}
        <form action={createSponsorLinkAction.bind(null, id)}>
          <label className="f"><input type="checkbox" name="agreed" /> The coachee has agreed to share a progress summary with their sponsor.</label>
          <div className="row"><input name="email" type="email" aria-label="Email the link to (optional, not stored)" placeholder="Email it to the sponsor (optional)" style={{ width: 260 }} /><button className="btn ghost">Create sponsor link</button></div>
        </form>
        <form action={revokeSponsorLinksAction.bind(null, id)} style={{ marginTop: 8 }}><button className="btn ghost">Switch off sponsor links</button></form>
      </div>

      <div className="panel" id="messages">
        <h2>Messages</h2>
        <p className="lead">Short messages between you and this coachee, in their coaching space. They get a generic notification (push, and email if you add an address below). Not for urgent or crisis matters.</p>
        {thread.length ? <ul className="clean">{thread.map((m) => <li key={m.id} style={{ margin: "8px 0" }}><span className="pill">{m.from === "coach" ? "You" : "Coachee"}</span> {m.text} <span className="note">{new Date(m.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></li>)}</ul> : <p className="note">No messages yet.</p>}
        <form action={sendCoachMessageAction.bind(null, id)}>
          <label className="f" htmlFor="msg">Message</label><textarea id="msg" name="text" rows={3} maxLength={2000} required />
          <div className="row" style={{ marginTop: 8 }}><button className="btn">Send</button></div>
        </form>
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

      <QuestionnairePanel coacheeId={id} data={qdata} />
      <ProgressPanel coacheeId={id} data={progress} />

      <div className="panel">
        <h2>Coachee&apos;s own page</h2>
        <p className="lead">A private phone page for goals, experiments, notes and your approved feedback. Valid 90 days.</p>
        {app ? <div className="alert" style={{ marginBottom: 12 }}>{emailed ? "Emailed. " : ""}Link (shown once): <code>{`${process.env.APP_URL ?? ""}/me/${app}`}</code></div> : null}
        <div className="row"><form action={createCoacheeLinkAction.bind(null, id)} className="row"><input name="email" type="email" aria-label="Email the link to (optional, not stored)" placeholder="Email it to (optional)" style={{ width: 220 }} /><button className="btn ghost">Create a link</button></form><form action={revokeCoacheeLinkAction.bind(null, id)}><button className="btn ghost">Switch off existing links</button></form></div>
        {fromCoachee.length ? <><h3>From the coachee</h3><ul className="clean">{fromCoachee.map((n) => <li key={n.id}><span className="pill">{n.kind === "topic" ? "Topic" : n.kind === "reflection" ? "Reflection" : "Note"}</span> {n.text}
          {n.kind === "reflection" ? (() => {
            const r = advice.find((a) => a.sourceNoteId === n.id);
            return r ? (
              <form action={saveAdviceAction.bind(null, `/coachees/${id}`, r.id)} style={{ marginTop: 6 }}>
                <textarea name="text" rows={4} aria-label="Reply to the reflection" defaultValue={r.text} />
                <label className="f"><input type="checkbox" name="approve" defaultChecked={r.approved} /> Approved: show it to the coachee</label>
                <div className="row"><button className="btn ghost">Save</button><span className="pill">{r.approved ? "Visible" : "Draft"}</span></div>
              </form>
            ) : <form action={draftReplyAction.bind(null, id, n.id)} style={{ marginTop: 6 }}><button className="btn ghost">Draft a reply with AI</button><span className="note"> You edit and approve it before they see it.</span></form>;
          })() : null}
        </li>)}</ul></> : null}
      </div>

      <div className="panel">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Sessions</h2>
          <form action={createSessionAction.bind(null, id)}><button className="btn">New session</button></form>
        </div>
        <table className="t"><thead><tr><th>#</th><th>Status</th><th></th></tr></thead><tbody>
          {sess.length === 0 ? <tr><td colSpan={3}>No sessions yet.</td></tr> : sess.map((s) => (
            <tr key={s.id}><td>{s.number}</td><td><span className="pill">{s.status.replace("_", " ")}</span></td><td><Link href={`/sessions/${s.id}`}>Open</Link></td></tr>
          ))}
        </tbody></table>
      </div>

      <div className="panel">
        <h2>Type of coaching</h2>
        <p className="note">{getType(c.coachingType) ? <>{getType(c.coachingType)!.summary} Start with: {getType(c.coachingType)!.startWith.join(", ").replaceAll("-", " ")}. <Link href="/guide">See the guide</Link>.</> : <>What is this engagement about? <Link href="/guide">See the guide</Link>.</>}</p>
        <form action={setCoachingTypeAction.bind(null, id)} className="row">
          <select name="type" aria-label="Type of coaching" defaultValue={c.coachingType ?? ""} style={{ width: 280 }}><option value="">Not set</option>{COACHING_TYPES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <button className="btn">Save</button>
        </form>
      </div>

      <div className="panel">
        <h2>Coaching model</h2>
        <p className="note">The four layers always run underneath. A model adds stage prompts to the briefing. Now: {(models.find((m) => m.id === c.coachingModel) ?? models[0]!).name}. {(models.find((m) => m.id === c.coachingModel) ?? models[0]!).summary} <Link href="/models">Write your own model</Link></p>
        <form action={setCoachingModelAction.bind(null, id)} className="row">
          <select name="model" aria-label="Coaching model" defaultValue={c.coachingModel} style={{ width: 240 }}>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          <button className="btn">Save</button>
        </form>
      </div>

      <div className="grid">
        <div className="panel">
          <h2>Goal</h2>
          <p className="note">Describe the goal and the three kinds of evidence of success.</p>
          <form action={saveGoal.bind(null, id)}>
            <label className="f" htmlFor="text">Goal</label><textarea id="text" name="text" defaultValue={goal?.text ?? ""} required />
            <label className="f" htmlFor="behaviour">Behaviour: what would be seen</label><input id="behaviour" name="behaviour" type="text" defaultValue={goal?.evidenceBehaviour ?? ""} />
            <label className="f" htmlFor="perception">Perception: what others would say</label><input id="perception" name="perception" type="text" defaultValue={goal?.evidencePerception ?? ""} />
            <label className="f" htmlFor="impact">Business impact: what would change</label><input id="impact" name="impact" type="text" defaultValue={goal?.evidenceImpact ?? ""} />
            <div className="row" style={{ marginTop: 12 }}><button className="btn">Save goal</button></div>
          </form>
        </div>

        <div className="panel">
          <h2>Where you are</h2>
          <p className="note">These set the layer the app proposes for the next session. You can always change it.</p>
          <form action={setMilestones.bind(null, id)}>
            <label className="f"><input type="checkbox" name="contract" defaultChecked={!!c.contractAgreedAt} /> Contract agreed with coachee and sponsor</label>
            <label className="f"><input type="checkbox" name="drivers" defaultChecked={!!c.driversExploredAt} /> Drivers and derailers explored</label>
            <div className="row" style={{ marginTop: 12 }}><button className="btn ghost">Save</button></div>
          </form>
        </div>
      </div>

      <div className="panel">
        <h2>Assessments</h2>
        {results.map((r) => {
          const p = resolved.get(r.assessmentId);
          return (
            <div key={r.id} className="card" style={{ marginBottom: 8 }}>
              <h3>{p?.name ?? r.assessmentId}</h3>
              {p ? (
                <>
                  <p className="note" style={{ margin: "4px 0" }}>Scores only until the interpretation framework is approved.</p>
                  <ul className="clean">{highlights(p, r.scores).slice(0, 4).map((h) => <li key={h.scaleId}>{h.scaleName}: {h.score} <span className={`pill ${h.band === "high" ? "warn" : ""}`}>{h.band}</span></li>)}</ul>
                </>
              ) : null}
            </div>
          );
        })}
        <h3>Import from a report PDF</h3>
        <PdfImport coacheeId={id} assessments={allAssessments.map((a) => ({ id: a.id, name: a.name }))} allLicensed={allAssessments.every((a) => licensed.get(a.id))} />
        <h3 style={{ marginTop: 20 }}>Or type or paste the scores</h3>
        <form action={importAssessmentAction.bind(null, id)} encType="multipart/form-data">
          <label className="f" htmlFor="assessment">Assessment</label>
          <select id="assessment" name="assessment">{allAssessments.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <label className="f"><input type="checkbox" name="licence" /> I hold the licence or certification to use this assessment{allAssessments.every((a) => licensed.get(a.id)) ? " (already confirmed)" : ""}.</label>
          <label className="f" htmlFor="file">Or a results file (CSV)</label><input id="file" name="file" type="file" accept=".csv,text/csv" />
          <label className="f" htmlFor="pasted">Or paste the results</label><textarea id="pasted" name="pasted" placeholder={"scale,score\nExcitable,34\n..."} />
          <div className="row" style={{ marginTop: 12 }}><button className="btn">Import</button></div>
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
    </Shell>
  );
}
