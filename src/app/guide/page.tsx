import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { COACHING_TYPES, COMPETENCY_AREAS, SESSION_FLOW, BOUNDARIES } from "@/lib/model/coaching-types";
import { COACHING_MODELS } from "@/lib/model/coaching-models";
import { ACTIVITIES } from "@/lib/model/activities";
import { QUESTIONNAIRES, getQuestionnaire } from "@/lib/questionnaires/defs";

export const metadata = { title: "Coaching guide" };

export default async function Page() {
  const { name } = await requireCoach();
  return (
    <Shell name={name}>
      <h1>Coaching guide</h1>
      <p className="lead">Short guidelines for running a coaching engagement: the type of coaching, how a session flows, which questionnaire to start with, and where the boundaries are.</p>

      <div className="panel"><h2>A session, step by step</h2>
        <ol style={{ margin: 0, paddingLeft: 20 }}>{SESSION_FLOW.map((s) => <li key={s.step} style={{ margin: "6px 0" }}><strong>{s.step}.</strong> {s.detail}</li>)}</ol>
      </div>

      <div className="panel"><h2>Types of coaching</h2>
        <div className="grid">
          {COACHING_TYPES.map((t) => (
            <div key={t.id} className="card">
              <strong>{t.name}</strong>
              <p className="note" style={{ margin: "4px 0 8px" }}>{t.summary}</p>
              <p style={{ margin: "0 0 4px" }}><strong>Typical focus</strong></p>
              <ul className="clean">{t.typicalFocus.map((f) => <li key={f}>{f}</li>)}</ul>
              <p style={{ margin: "8px 0 4px" }}><strong>Start with</strong>: {t.startWith.map((q) => getQuestionnaire(q)?.name).join(", ")}</p>
              <p style={{ margin: "8px 0 4px" }}><strong>First session questions</strong></p>
              <ul className="clean">{t.firstSession.map((f) => <li key={f}>{f}</li>)}</ul>
              <p className="note" style={{ marginBottom: 0 }}><strong>Watch for:</strong> {t.watchFor}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="panel"><h2>Coaching models</h2>
        <p className="note">The four layers (Relationship, Insight, Change, Transfer) always run underneath. A model adds stage prompts.</p>
        <ul className="clean">{COACHING_MODELS.map((m) => <li key={m.id}><strong>{m.name}.</strong> {m.summary}</li>)}</ul>
      </div>

      <div className="panel"><h2>Questionnaires you can send</h2>
        <ul className="clean">{QUESTIONNAIRES.map((q) => <li key={q.id}><strong>{q.name}</strong> (~{q.minutes} min). {q.purpose}</li>)}</ul>
        <p className="note">These are starting points for conversation. They are not validated tests. For a validated instrument, use the assessment library.</p>
      </div>

      <div className="panel"><h2>Activity library</h2>
        <p className="note">Set any of these for a coachee from their page. They answer a reflection question when done.</p>
        <div className="grid">{ACTIVITIES.map((a) => <div key={a.id} className="card"><strong>{a.title}</strong> <span className="note">{a.minutes} min, {a.focus}</span><p style={{ margin: "6px 0 0" }}>{a.instructions}</p></div>)}</div>
      </div>

      <div className="panel"><h2>What good coaching looks like</h2>
        <div className="grid">{COMPETENCY_AREAS.map((a) => <div key={a.name} className="card"><strong>{a.name}</strong><ul className="clean">{a.points.map((p) => <li key={p}>{p}</li>)}</ul></div>)}</div>
        <p className="note">Orientation only, in our own words. See the International Coaching Federation for the full competency framework.</p>
      </div>

      <div className="panel"><h2>Boundaries and duty of care</h2>
        <ul>{BOUNDARIES.map((b) => <li key={b} style={{ margin: "6px 0" }}>{b}</li>)}</ul>
      </div>
    </Shell>
  );
}
