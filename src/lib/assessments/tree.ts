import type { Polarity } from "./model-map";
import { HOGAN_DATA } from "./data/hogan";
import { PERSONALITY_DATA } from "./data/personality";
import { STYLES_DATA } from "./data/styles";
import { LEADERSHIP_DATA } from "./data/leadership";

/**
 * The full structure of every assessment: scales, and under them the subscales, facets, competencies and themes that
 * the publishers' sample reports show. Names follow each publisher's own names; the wording of "about", "high" and
 * "low" is original to Huvoxa. The top level matches the scales the catalogue stores. Everything below is optional:
 * a coach can enter just the top level, or every score in the report.
 *
 * Text is written in a compact line format so hundreds of entries stay readable and reviewable:
 *   @assessment-id move
 *   # Scale | what it looks at | what high tends to look like at work | what low tends to look like | polarity
 *   ## Subscale | ...                                     (## one level down, ### two levels)
 *   #! Group | what it holds                               (a heading only: it has no score of its own)
 * polarity is optional: + more is better, ! less is better (or overplay for the HDS), ~ preference. It is inherited from
 * the parent when left out. An optional sixth field lists theme links (e.g. decision-making+;self-awareness!) for
 * entries whose meaning differs from the parent's; otherwise the parent's themes are used.
 *
 * move says how far the score can move: "stable" (a preference, it does not change: what changes is how it is used),
 * "slow" (a trait: aim at behaviour, not at the score) or "trainable" (a skill or habit that moves with practice).
 */
export type Move = "stable" | "slow" | "trainable";
export type TreeNode = {
  name: string; about: string; high: string; low: string;
  pol?: Polarity; links?: string[]; parent: string | null; depth: number; group: boolean; kids: string[]; move: Move;
};
export type Tree = { id: string; move: Move; nodes: TreeNode[]; byName: Map<string, TreeNode> };

function parse(text: string): Tree[] {
  const trees: Tree[] = [];
  let cur: Tree | null = null;
  const stack: TreeNode[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("@")) {
      const [id, move] = line.slice(1).trim().split(/\s+/);
      cur = { id: id!, move: (move as Move) ?? "slow", nodes: [], byName: new Map() };
      trees.push(cur);
      stack.length = 0;
      continue;
    }
    if (!cur) throw new Error(`Assessment data line before an @id: ${line}`);
    const m = line.match(/^(#{1,4})(!?)\s+(.*)$/);
    if (!m) throw new Error(`Bad assessment data line: ${line}`);
    const depth = m[1]!.length;
    const group = m[2] === "!";
    const [name, about = "", high = "", low = "", pol = "", links = ""] = m[3]!.split("|").map((x) => x.trim());
    if (cur.byName.has(name!)) throw new Error(`Duplicate name "${name}" in ${cur.id}`);
    stack.length = depth - 1;
    const parent = stack[depth - 2] ?? null;
    const node: TreeNode = { name: name!, about, high, low, pol: (["+", "!", "~"].includes(pol) ? pol : undefined) as Polarity | undefined, links: links ? links.split(";").map((x) => x.trim()) : undefined, parent: parent?.name ?? null, depth, group, kids: [], move: cur.move };
    parent?.kids.push(node.name);
    stack[depth - 1] = node;
    cur.nodes.push(node);
    cur.byName.set(node.name, node);
  }
  return trees;
}

const ALL = [...parse(HOGAN_DATA), ...parse(PERSONALITY_DATA), ...parse(STYLES_DATA), ...parse(LEADERSHIP_DATA)];
const BY_ID = new Map(ALL.map((t) => [t.id, t]));

export const treeFor = (assessmentId: string) => BY_ID.get(assessmentId);
export const nodeFor = (assessmentId: string, name: string) => BY_ID.get(assessmentId)?.byName.get(name);
/** Every scale that carries a score (groups are headings only), below the top level too. */
export const scoredNames = (assessmentId: string) => (BY_ID.get(assessmentId)?.nodes ?? []).filter((n) => !n.group).map((n) => n.name);
export const ancestors = (assessmentId: string, name: string): TreeNode[] => {
  const out: TreeNode[] = [];
  let n = nodeFor(assessmentId, name);
  while (n?.parent) { n = nodeFor(assessmentId, n.parent); if (n) out.push(n); }
  return out;
};
export const allTrees = () => ALL;
