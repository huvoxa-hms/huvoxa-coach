import { requiredScales } from "@/lib/assessments/types";
import Link from "next/link";
import AssessmentCard from "./AssessmentCard";
import { PdfImport } from "./PdfImport";
import AssessmentTabs, { type ToolView } from "./AssessmentTabs";
import { itemFor } from "@/lib/assessments/explainer";
import { nodeFor } from "@/lib/assessments/tree";
import { SCALE_NOTES } from "@/lib/assessments/scale-notes";
import { CATALOGUE, catalogueItem } from "@/lib/assessments/catalogue";
import { assignQuestionnaireAction, cancelQuestionnaireAction } from "@/app/actions/phase2";
import { getQuestionnaire } from "@/lib/questionnaires/defs";
import type { AssessmentPlugin } from "@/lib/assessments/types";

type Row = { id: string; assessmentId: string; label: string | null; scores: Record<string, number>; importedAt: Date };
const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * One place for everything that tells you about a coachee: questionnaires, assessment reports, 360s.
 * Pick a tool, see what you will get, then act. Every tool can be used again and again; results sit below by round.
 */
export default function InsightsHub({ coacheeId, plugins, results, open, extraCustom, view, slot, hasResults }: { hasResults: boolean; view: "q" | "a" | "f"; slot?: React.ReactNode; coacheeId: string; plugins: Map<string, AssessmentPlugin>; results: Row[]; open: { id: string; questionnaireId: string }[]; extraCustom: AssessmentPlugin[] }) {
  const groups: [string, string, typeof CATALOGUE][] = [
    ["Questionnaires", "Your coachee answers these in their own app. Quick, and the best place to start.", CATALOGUE.filter((c) => c.kind === "questionnaire")],
    ["Assessments", "Done outside the app. You add the report and the results appear here as charts.", CATALOGUE.filter((c) => c.kind === "assessment")],
    ["Feedback from others", "People around the coachee answer, so you see how they come across.", CATALOGUE.filter((c) => c.kind === "360")],
  ];
  const want = view === "q" ? "Questionnaires" : view === "a" ? "Assessments" : "Feedback from others";
  const shown = groups.filter(([title]) => title === want);
  return (
    <>
      {shown.map(([title, lead, items]) => (
        <details key={title} className="ins-add" open={!hasResults}>
          <summary><span className="btn">+ {view === "q" ? "Send a questionnaire" : view === "a" ? "Add an assessment report" : "Start a 360"}</span></summary><p className="note">{lead}</p>
          <div className="agrid">
            {items.map((it) => {
              const p = plugins.get(it.id);
              return (
                <AssessmentCard key={it.id} item={it}>
                  {it.kind === "questionnaire" ? (
                    <form action={assignQuestionnaireAction.bind(null, coacheeId)}><input type="hidden" name="questionnaire" value={it.id} /><button className="btn">Send to coachee</button> <span className="note">They get it in their app and you see the result here. You can send it again later to show change.</span></form>
                  ) : it.kind === "360" ? (
                    <div className="row"><Link className="btn" href={`/coachees/${coacheeId}/360`}>Open 360 rounds</Link><span className="note">Start a before round, add raters, send their links. Start another round later to compare.</span></div>
                  ) : p ? <PdfImport coacheeId={coacheeId} assessmentId={it.id} scales={requiredScales(p).map((s) => ({ id: s.id, name: s.name }))} min={p.scales[0]?.min} max={p.scales[0]?.max} /> : null}
                </AssessmentCard>
              );
            })}
            {title === "Assessments" ? extraCustom.map((p) => (
              <AssessmentCard key={p.id} item={{ id: p.id, kind: "assessment", name: p.name, by: p.publisher, category: "Your own", tint: "#64748b", blurb: "An assessment you added in your library.", measures: p.scales.map((s) => s.name).join(", "), format: "Upload the report PDF", use: "Your own tool.", example: { chart: "bars", rows: p.scales.slice(0, 5).map((s, i) => ({ label: s.name, score: [70, 40, 60, 30, 55][i]! })), reading: "Sample layout with invented numbers.", ask: ["What do you recognise here?"] } }}>
                <PdfImport coacheeId={coacheeId} assessmentId={p.id} scales={p.scales.map((s) => ({ id: s.id, name: s.name }))} />
              </AssessmentCard>
            )) : null}
          </div>
        </details>
      ))}
      {slot}
      {view === "a" ? <ResultsByTool results={results} plugins={plugins} coacheeId={coacheeId} /> : null}
      {open.length && view === "q" ? <div className="panel"><h3>Waiting for your coachee</h3><ul className="clean">{open.map((o) => <li key={o.id}>{getQuestionnaire(o.questionnaireId)?.name} <form action={cancelQuestionnaireAction.bind(null, coacheeId, o.id)} style={{ display: "inline" }}><button className="btn ghost" style={{ padding: "2px 10px" }}>Cancel</button></form></li>)}</ul></div> : null}
    </>
  );
}

/** Every saved assessment result as one tab per tool: what stands out, what each scale measures, and what it tends to look like at work. */
function ResultsByTool({ results, plugins, coacheeId }: { results: Row[]; plugins: Map<string, AssessmentPlugin>; coacheeId: string }) {
  const byTool = new Map<string, Row[]>();
  for (const r of results) byTool.set(r.assessmentId, [...(byTool.get(r.assessmentId) ?? []), r]);
  if (!results.length) return <section id="results"><h2 style={{ marginTop: 22 }}>Reports so far</h2><p className="note">No assessment reports added yet. Use the + button above and the results appear here, explained scale by scale.</p></section>;
  const tools: ToolView[] = [];
  for (const [id, rows] of byTool) {
    const p = plugins.get(id);
    if (!p) continue;
    const sorted = [...rows].sort((a, b) => +a.importedAt - +b.importedAt);
    const latest = sorted[sorted.length - 1]!;
    const scales = p.scales.filter((s) => latest.scores[s.id] !== undefined).map((s) => {
      const it = itemFor({ assessmentId: id, scale: s.name, score: latest.scores[s.id]! });
      const node = nodeFor(id, s.name);
      const first = sorted[0]!.scores[s.id];
      return { name: s.name, score: latest.scores[s.id]!, min: s.min, max: s.max, zone: it?.zone ?? "mid", kind: it?.kind ?? "style", about: node?.about || SCALE_NOTES[id]?.[s.name] || "",
        reading: it ? (it.zone === "low" ? node?.low : it.zone === "high" ? node?.high : "") || "" : "", change: sorted.length > 1 && first !== undefined ? latest.scores[s.id]! - first : null };
    });
    tools.push({ id, name: p.name, tint: catalogueItem(id)?.tint ?? "#38bdf8", rounds: sorted.length, latest: `${latest.label || "Result"}, ${fmt(latest.importedAt)}`, scales,
      history: sorted.length > 1 ? { cols: sorted.map((r) => r.label || fmt(r.importedAt)), rows: p.scales.filter((s) => sorted.some((r) => r.scores[s.id] !== undefined)).map((s) => ({ name: s.name, vals: sorted.map((r) => r.scores[s.id] ?? null) })) } : null });
  }
  return <AssessmentTabs coacheeId={coacheeId} tools={tools} />;
}
