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
writeFileSync("docs/ASSESSMENT_MODEL_MAP.md", L.join("\n"));
