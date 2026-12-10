import Link from "next/link";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { orgsForEmail } from "@/lib/team/service";
import { listModels } from "@/lib/model/custom-models";
import { LAYER_LABEL } from "@/lib/model/layers";
import { createModelAction, deleteModelAction } from "@/app/actions/models";

export const metadata = { title: "Coaching models" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { actor, name, email } = await requireCoach();
  const { error, saved } = await searchParams;
  const db = getDb();
  const models = await listModels(db, actor.userId);
  const ownedOrgs = (await orgsForEmail(db, email)).filter((o) => o.isOwner);
  return (
    <Shell name={name}>
      <p className="note"><Link href="/library">Library</Link></p>
      <h1>Coaching models</h1>
      <p className="lead">The four layers always run underneath. A model is a lens on top: its stages show as prompts in the briefing, matched to the layer the session is in. Write your own, or use GROW, OSKAR, CLEAR or FUEL. Pick a model on each coachee&apos;s page.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {saved ? <div className="alert">Saved.</div> : null}

      {models.filter((m) => m.custom).map((m) => (
        <div className="panel" key={m.id}>
          <h2>{m.name}</h2>
          {m.summary ? <p className="note">{m.summary}</p> : null}
          <table className="t"><thead><tr><th>Stage</th><th>Layer</th><th>Purpose and prompts</th></tr></thead><tbody>
            {m.stages.map((s) => <tr key={s.id}><td>{s.label}</td><td>{LAYER_LABEL[s.layer as keyof typeof LAYER_LABEL]}</td><td>{s.purpose}{s.prompts.length ? <ul className="clean">{s.prompts.map((p) => <li key={p}>{p}</li>)}</ul> : null}</td></tr>)}
          </tbody></table>
          {m.mine ? <form action={deleteModelAction.bind(null, m.id.replace("custom:", ""))}><button className="btn ghost">Delete this model</button></form> : <p className="note">Shared by your team owner.</p>}
        </div>
      ))}

      <div className="panel">
        <h2>Write your own model</h2>
        <p className="note">One stage per line, parts separated by a vertical bar: <strong>Name | Layer | Purpose | prompt ; prompt</strong>. Layer is Relationship, Insight, Change or Transfer. Example:</p>
        <pre className="note" style={{ whiteSpace: "pre-wrap" }}>{"Arrive | Relationship | Settle in and agree the focus | What do you need from today? ; What would make this useful?\nNotice | Insight | See what is going on | What keeps repeating? ; What do others see?\nTry | Change | Choose one experiment | What will you try this week?"}</pre>
        <form action={createModelAction}>
          <label className="f" htmlFor="name">Name</label><input id="name" name="name" type="text" required maxLength={60} />
          <label className="f" htmlFor="summary">One-line summary</label><input id="summary" name="summary" type="text" maxLength={200} />
          <label className="f" htmlFor="stages">Stages (at least two)</label><textarea id="stages" name="stages" rows={7} required />
          {ownedOrgs.length ? <><label className="f" htmlFor="org">Share with</label><select id="org" name="org"><option value="">Only me</option>{ownedOrgs.map((o) => <option key={o.id} value={o.id}>Everyone in {o.name}</option>)}</select></> : null}
          <div className="row" style={{ marginTop: 12 }}><button className="btn">Create model</button></div>
        </form>
      </div>
    </Shell>
  );
}
