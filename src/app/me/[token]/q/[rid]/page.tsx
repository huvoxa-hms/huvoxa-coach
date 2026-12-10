import Link from "next/link";
import { getDb } from "@/lib/db";
import { openForCoachee } from "@/lib/questionnaires/service";
import { LIKERT_LABELS, type LikertItem } from "@/lib/questionnaires/defs";
import { submitQuestionnaireAction } from "@/app/actions/phase2";

export const dynamic = "force-dynamic";
export const metadata = { title: "Questionnaire", robots: { index: false, follow: false } };

const Likert = ({ it }: { it: LikertItem }) => (
  <fieldset className="card" style={{ marginBottom: 10 }}>
    <legend style={{ fontSize: 15, padding: "0 4px" }}>{it.text}</legend>
    <div className="row" style={{ gap: 6 }}>
      {LIKERT_LABELS.map((l, i) => (
        <label key={l} style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 13 }}><input type="radio" name={`l_${it.id}`} value={i + 1} required /> {l}</label>
      ))}
    </div>
  </fieldset>
);

const Rating = ({ name, label }: { name: string; label: string }) => (
  <label style={{ display: "block", fontSize: 13 }}>{label}
    <select name={name} required defaultValue="" style={{ marginLeft: 6 }}>
      <option value="" disabled>Choose</option>
      {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
    </select>
  </label>
);

export default async function Page({ params, searchParams }: { params: Promise<{ token: string; rid: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token, rid } = await params;
  const { error } = await searchParams;
  const f = await openForCoachee(getDb(), token, rid);
  if (!f) return <main className="wrap"><h1>This questionnaire is not available</h1><p className="lead">It may already be completed. <Link href={`/me/${token}`}>Back to my coaching</Link></p></main>;
  const { def } = f;
  return (
    <main className="wrap" style={{ maxWidth: 620 }}>
      <p className="note"><Link href={`/me/${token}`}>My coaching</Link></p>
      <h1>{def.name}</h1>
      <p className="lead">About {def.minutes} minutes. There are no right answers. Go with your first reaction. Your coach sees your answers; no one else does.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      <form action={submitQuestionnaireAction.bind(null, token, rid)}>
        {def.kind === "needs" ? (
          <>
            <div className="panel">
              <h2>Where you are now</h2>
              <p className="note">For each area, say how important it is to you (1 = not at all, 10 = vital) and how satisfied you are today (1 = very unsatisfied, 10 = fully satisfied).</p>
              {def.domains.map((d) => (
                <div key={d.id} className="card" style={{ marginBottom: 10 }}>
                  <strong>{d.name}</strong>
                  <div className="row" style={{ marginTop: 6 }}><Rating name={`imp_${d.id}`} label="Importance" /><Rating name={`sat_${d.id}`} label="Satisfaction" /></div>
                </div>
              ))}
            </div>
            <div className="panel"><h2>Readiness</h2>{def.readiness.map((it) => <Likert key={it.id} it={it} />)}</div>
          </>
        ) : def.kind === "wheel" ? (
          <div className="panel">
            <h2>How satisfied are you with each area?</h2>
            <p className="note">1 = very unsatisfied, 10 = fully satisfied.</p>
            {def.areas.map((a) => <div key={a.id} className="card" style={{ marginBottom: 10 }}><strong>{a.name}</strong><div style={{ marginTop: 6 }}><Rating name={`sat_${a.id}`} label="Satisfaction" /></div></div>)}
          </div>
        ) : <div className="panel">{def.items.map((it) => <Likert key={it.id} it={it} />)}</div>}
        {def.open?.length ? (
          <div className="panel"><h2>In your own words</h2>
            {def.open.map((q) => (
              <div key={q.id} style={{ marginBottom: 10 }}>
                <label className="f" htmlFor={`t_${q.id}`}>{q.text}{q.hint ? <span className="note"> ({q.hint})</span> : null}</label>
                <textarea id={`t_${q.id}`} name={`t_${q.id}`} rows={3} maxLength={2000} />
              </div>
            ))}
          </div>
        ) : null}
        <button className="btn">Send to my coach</button>
        <p className="note">{def.caveat}</p>
      </form>
    </main>
  );
}
