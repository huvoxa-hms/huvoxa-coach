import { writeFileSync } from "node:fs";
import { COACHING_MODELS } from "@/lib/model/coaching-models";
import { THEMES, SCALE_MAP, parseLink } from "@/lib/assessments/model-map";
import { CATALOGUE } from "@/lib/assessments/catalogue";
const pol = { "+": "strength", "!": "watch-out", "~": "preference" } as const;
const L: string[] = ["# Assessment to coaching model map", "",
"Generated from `src/lib/assessments/model-map.ts`. Do not edit by hand; run `npx tsx scripts/gen-model-map-doc.ts`.", "",
"Every assessment scale feeds one to three common themes. Every theme sits in one or more of the four layers and in stages of each built-in model. Polarity says what a HIGH score means for the theme: strength, watch-out or preference.", "",
"## Themes to layers and stages", "", "| Theme | Layers | " + COACHING_MODELS.filter(m=>m.stages.length).map(m=>m.name).join(" | ") + " |", "|---|---|" + COACHING_MODELS.filter(m=>m.stages.length).map(()=>"---|").join("")];
for (const t of THEMES) L.push(`| ${t.label} | ${t.layers.join(", ")} | ` + COACHING_MODELS.filter(m=>m.stages.length).map(m=>(t.stages[m.id]??[]).map(id=>m.stages.find(s=>s.id===id)?.label ?? id).join(", ")).join(" | ") + " |");
L.push("", "## Scales to themes", "");
for (const a of CATALOGUE.filter(c=>SCALE_MAP[c.id])) {
  L.push(`### ${a.name}`, "", "| Scale | Themes (high score means) |", "|---|---|");
  for (const [s, links] of Object.entries(SCALE_MAP[a.id]!)) L.push(`| ${s} | ` + links.map(l=>{const p=parseLink(l);return `${THEMES.find(t=>t.id===p.theme)!.label} (${pol[p.polarity]})`;}).join("; ") + " |");
  L.push("");
}
L.push("## Decisions and assumptions", "",
"* **STAR was not in the system.** It was added as a built-in model (Situation, Task, Action, Result) with original prompts. Layers: Situation = Insight, Task = Relationship, Action = Change, Result = Transfer.",
"* Hub-and-spoke: scales map to 16 themes, themes map to models. A new test or model needs one table, not a grid.",
"* Custom models have no explicit table; their stages are matched to themes by layer.",
"* Only scales already stored in the catalogue are mapped. Subscales come with the importer work.",
"* Mapping places scales in the conversation; it does not interpret scores. Interpretation follows the evidence rules.",
"* Theme links are judgement from the sample report structures. Coach review is expected; DISC relationship links were added from coach input.",
"* Score combinations (for example DISC high Dominance with low Influence) are in report-template.ts as patterns.", "");
writeFileSync("docs/ASSESSMENT_MODEL_MAP.md", L.join("\n"));
