import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listLibrary } from "@/lib/library/questions";
import { listCustom } from "@/lib/library/assessments";
import { CHECKPOINTS, LAYERS, LAYER_LABEL } from "@/lib/model/layers";
import { addQuestionAction, createAssessmentAction, deleteAssessmentAction, deleteQuestionAction, requestFrameworkAction, toggleQuestionAction } from "@/app/actions/library";

export const metadata = { title: "Library" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; requested?: string }> }) {
  const { actor, name } = await requireCoach();
  const { error, saved, requested } = await searchParams;
  const db = getDb();
  const qs = await listLibrary(db, actor);
  const custom = await listCustom(db, actor.userId);
  return (
    <Shell name={name}>
      <h1>Library</h1>
      <p className="note">Your questions and assessments. Only you see what you add. Also: <a href="/models">your own coaching models</a>.</p>
      {error ? <div className="alert bad" role="alert" style={{ marginTop: 12 }}>{error}</div> : null}
      {saved ? <div className="alert" style={{ marginTop: 12, background: "var(--ok-bg)", color: "var(--ok)" }}>Saved.</div> : null}
      {requested ? <div className="alert" style={{ marginTop: 12, background: "var(--ok-bg)", color: "var(--ok)" }}>Request sent.</div> : null}

      <div className="panel" style={{ marginTop: 16 }}>
        <h2>Add a question</h2>
        <form action={addQuestionAction}>
          <label className="f" htmlFor="layer">Layer</label>
          <select id="layer" name="layer">{LAYERS.map((l) => <option key={l} value={l}>{LAYER_LABEL[l]}</option>)}</select>
          <label className="f" htmlFor="checkpoint">Checkpoint</label>
          <select id="checkpoint" name="checkpoint">{LAYERS.flatMap((l) => CHECKPOINTS[l].map((c) => <option key={`${l}-${c}`} value={c}>{LAYER_LABEL[l]}: {c}</option>))}</select>
          <p className="note">The checkpoint must belong to the layer you chose.</p>
          <label className="f" htmlFor="text">Question</label><textarea id="text" name="text" required />
          <label className="f" htmlFor="intent">What is it for?</label><input id="intent" name="intent" required />
          <button className="btn" type="submit">Add question</button>
        </form>
      </div>

      <div className="panel">
        <h2>Questions</h2>
        {LAYERS.map((l) => {
          const rows = qs.filter((x) => x.layer === l);
          return (
            <div key={l} style={{ marginBottom: 12 }}>
              <h3>{LAYER_LABEL[l]}</h3>
              {rows.length === 0 ? <p className="note">None.</p> : null}
              <ul className="clean">
                {rows.map((x) => (
                  <li key={x.id} style={{ opacity: x.active ? 1 : 0.5 }}>
                    {x.text} <span className="pill">{x.checkpoint}</span> {x.own ? <span className="pill">yours</span> : null}
                    <form style={{ display: "inline" }} action={toggleQuestionAction.bind(null, x.id, x.active)}><button className="btn ghost" type="submit">{x.active ? "Hide" : "Show"}</button></form>
                    {x.own ? <form style={{ display: "inline" }} action={deleteQuestionAction.bind(null, x.id)}><button className="btn ghost" type="submit">Delete</button></form> : null}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="panel">
        <h2>Add your own assessment</h2>
        <p className="note">Scores per scale, 0 to 100. Until an interpretation framework is reviewed and approved you see raw scores only, with no AI interpretation.</p>
        <form action={createAssessmentAction}>
          <label className="f" htmlFor="name">Name</label><input id="name" name="name" required />
          <label className="f" htmlFor="publisher">Publisher</label><input id="publisher" name="publisher" />
          <label className="f" htmlFor="scales">Scales (commas or new lines)</label><textarea id="scales" name="scales" required />
          <label className="f"><input type="checkbox" name="licence" /> I am licensed and accredited to use this assessment.</label>
          <button className="btn" type="submit">Add assessment</button>
        </form>
        {custom.length > 0 ? (
          <ul className="clean" style={{ marginTop: 12 }}>
            {custom.map((a) => (
              <li key={a.id}>{a.name} <span className="pill">{a.scales.length} scales</span> <span className="pill">raw scores only</span>
                <form style={{ display: "inline" }} action={deleteAssessmentAction.bind(null, a.id)}><button className="btn ghost" type="submit">Remove</button></form></li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="panel">
        <h2>Ask for an interpretation framework</h2>
        <p className="note">Tell the developer which tool you want interpreted. It is reviewed by a qualified person before any interpretation is shown.</p>
        <form action={requestFrameworkAction}>
          <label className="f" htmlFor="toolName">Tool</label><input id="toolName" name="toolName" required />
          <label className="f" htmlFor="note">Note</label><textarea id="note" name="note" />
          <button className="btn" type="submit">Send request</button>
        </form>
      </div>
    </Shell>
  );
}
