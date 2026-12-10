import Link from "next/link";
import Shell from "@/components/Shell";
import { requireSupervisor } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { LAYERS, LAYER_LABEL } from "@/lib/model/layers";
import { describeMetrics, type CoachMetrics } from "@/lib/pipeline/metrics";
import { SHARE_ITEMS, sharedView } from "@/lib/phase2/supervision";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor, name } = await requireSupervisor();
  const v = await sharedView(getDb(), actor, id);
  const it = v.items as Record<string, unknown>;
  const cov = it.layer_coverage as Record<string, number> | undefined;
  const cf = it.coach_feedback as { went_well: string[]; improve: string[] } | undefined;
  const cm = it.commitments as { trigger: string; action: string; fallback: string | null }[] | undefined;
  const bf = it.boundary_flags as { note: string; step: string }[] | undefined;
  const nf = it.next_focus as string[] | undefined;
  const mt = it.coach_metrics as CoachMetrics | undefined;
  return (
    <Shell name={name} supervisor>
      <p className="note"><Link href="/supervisor">Shared with you</Link></p>
      <h1>Shared session</h1>
      <p className="note">De-identified. Shared {v.sharedAt.toLocaleDateString("en-GB")}. Do not copy or pass on.</p>
      {typeof it.summary === "string" ? <div className="panel"><h3>{SHARE_ITEMS.summary}</h3><p>{it.summary}</p></div> : null}
      {cov ? <div className="panel"><h3>{SHARE_ITEMS.layer_coverage}</h3>{LAYERS.map((l) => <div key={l} className="row" style={{ flexWrap: "nowrap", margin: "6px 0" }}><span style={{ width: 100 }}>{LAYER_LABEL[l]}</span><div className="bar" style={{ flex: 1 }}><i style={{ width: `${cov[l] ?? 0}%` }} /></div><span style={{ width: 40, textAlign: "right" }}>{cov[l] ?? 0}%</span></div>)}</div> : null}
      {cm ? <div className="panel"><h3>{SHARE_ITEMS.commitments}</h3>{cm.length ? <ul className="clean">{cm.map((c, i) => <li key={i}>If {c.trigger}, {c.action}</li>)}</ul> : <p className="note">None.</p>}</div> : null}
      {cf ? <div className="panel"><h3>{SHARE_ITEMS.coach_feedback}</h3><p className="note" style={{ margin: 0 }}>Went well</p><ul className="clean">{cf.went_well.map((x, i) => <li key={i}>{x}</li>)}</ul><p className="note" style={{ margin: "8px 0 0" }}>To improve</p><ul className="clean">{cf.improve.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null}
      {bf ? <div className="panel"><h3>{SHARE_ITEMS.boundary_flags}</h3>{bf.length ? <ul className="clean">{bf.map((b, i) => <li key={i}>{b.note} <span className="pill">{b.step}</span></li>)}</ul> : <p className="note">None.</p>}</div> : null}
      {v.extracts.length ? <div className="panel"><h3>Transcript extracts</h3><p className="note">Moments the coach chose. De-identified. Do not copy or pass on.</p><div className="chat">{v.extracts.map((x, i) => <div key={i} className={`bubble ${x.who === "Coach" ? "me" : "them"}`}>{x.text}<small>{x.who} · {x.at}</small></div>)}</div></div> : null}
      {nf ? <div className="panel"><h3>{SHARE_ITEMS.next_focus}</h3><ul className="clean">{nf.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null}
      {mt && mt.questions !== undefined ? <div className="panel"><h3>{SHARE_ITEMS.coach_metrics}</h3><table className="t"><tbody>{describeMetrics(mt).map((m) => <tr key={m.label}><td>{m.label}</td><td><b>{m.value}</b></td><td className="note">{m.note}</td></tr>)}</tbody></table></div> : null}
    </Shell>
  );
}
