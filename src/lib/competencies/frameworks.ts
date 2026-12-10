/**
 * Competency sets a coach can rate their own sessions against. The app is not tied to any body's framework:
 * the sets below are starting points (names of public competency areas, with short descriptions in our own words),
 * and a coach can add their own. Ratings are the coach's own judgement, 1 to 5.
 */
export type Competency = { key: string; name: string; hint: string };
export type Framework = { id: string; name: string; builtIn: boolean; competencies: Competency[] };

export const BUILT_IN: Framework[] = [
  {
    id: "huvoxa", name: "Huvoxa four layers", builtIn: true,
    competencies: [
      { key: "relationship", name: "Relationship", hint: "Trust, safety and a shared purpose for the work." },
      { key: "insight", name: "Insight", hint: "The coachee sees something new about themselves or their situation." },
      { key: "change", name: "Change", hint: "Clear choices and experiments the coachee owns." },
      { key: "transfer", name: "Transfer", hint: "Learning carries into daily work and others notice it." },
    ],
  },
  {
    id: "icf", name: "ICF core competencies", builtIn: true,
    competencies: [
      { key: "ethics", name: "Demonstrates ethical practice", hint: "Confidentiality, boundaries, honesty about limits." },
      { key: "mindset", name: "Embodies a coaching mindset", hint: "Open, curious, client-centred, always learning." },
      { key: "agreements", name: "Establishes and maintains agreements", hint: "Clear scope, goals and how success will be known." },
      { key: "trust", name: "Cultivates trust and safety", hint: "A space where the coachee can be open." },
      { key: "presence", name: "Maintains presence", hint: "Fully attentive, calm with silence and emotion." },
      { key: "listening", name: "Listens actively", hint: "Hears meaning beyond words and reflects it back." },
      { key: "awareness", name: "Evokes awareness", hint: "Questions and reflections that open new views." },
      { key: "growth", name: "Facilitates client growth", hint: "Turns insight into action and ownership." },
    ],
  },
  {
    id: "emcc", name: "EMCC competence areas", builtIn: true,
    competencies: [
      { key: "self", name: "Understanding self", hint: "Aware of own biases, values and impact." },
      { key: "development", name: "Commitment to self-development", hint: "Reflects, takes supervision, keeps learning." },
      { key: "contract", name: "Managing the contract", hint: "Agrees purpose, boundaries and roles up front." },
      { key: "relationship", name: "Building the relationship", hint: "Works as a partner with the coachee." },
      { key: "learning", name: "Enabling insight and learning", hint: "Helps the coachee reflect and learn." },
      { key: "outcome", name: "Outcome and action orientation", hint: "Moves from talk to chosen action." },
      { key: "models", name: "Use of models and techniques", hint: "Uses tools with purpose, not by habit." },
      { key: "evaluation", name: "Evaluation", hint: "Checks what worked and what changed." },
    ],
  },
];

export const RATING_SCALE = [
  { v: 1, label: "Not yet" }, { v: 2, label: "Emerging" }, { v: 3, label: "Solid" }, { v: 4, label: "Strong" }, { v: 5, label: "Exemplary" },
];

/** Custom sets are typed one competency per line, optionally "Name: what it looks like". */
export function parseCustom(text: string): Competency[] {
  const out: Competency[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [name, ...rest] = line.split(":");
    const n = name!.trim().slice(0, 80);
    if (!n) continue;
    out.push({ key: `c${out.length + 1}`, name: n, hint: rest.join(":").trim().slice(0, 200) });
  }
  if (out.length < 2) throw new Error("Add at least two competencies, one per line");
  if (out.length > 20) throw new Error("A set can have at most 20 competencies");
  return out;
}

/** Rule-based, no AI: points at the lowest recent competency and at any that has dropped. */
export function hints(rows: { name: string; latest: number; average: number; count: number }[]): string[] {
  const out: string[] = [];
  const rated = rows.filter((r) => r.count > 0);
  if (!rated.length) return out;
  const lowest = [...rated].sort((a, b) => a.latest - b.latest)[0]!;
  if (lowest.latest <= 3) out.push(`Lowest in your latest rating: ${lowest.name} (${lowest.latest}). A good one to work on, or to bring to supervision.`);
  for (const r of rated) if (r.count >= 3 && r.latest <= r.average - 1) out.push(`${r.name} has dropped below your usual level (${r.latest} against an average of ${r.average.toFixed(1)}).`);
  return out;
}
