import { getAssessment } from "@/lib/assessments/registry";
import { itemFor, explainCombination, type Item } from "@/lib/assessments/explainer";
import { buildStory } from "@/lib/assessments/story";
import { allTrees } from "@/lib/assessments/tree";
import { catalogueItem } from "@/lib/assessments/catalogue";

/**
 * Live pictures of the results walkthrough for the public site.
 * Everything here is drawn from the same engine the app uses, so the pictures are never out of date.
 * Server components only: no scripts, so they are fast on a phone.
 */

const TONE: Record<string, string> = { strength: "#19b894", watch: "#ef6a5e", gap: "#f2a33a", style: "#4ad2e4", settled: "#7d8ea3" };
const tone = (k: string) => TONE[k] ?? "#4ad2e4";
const WORD: Record<string, string> = { strength: "Strength", watch: "Watch-out", gap: "Gap", style: "Style", settled: "Settled" };

export function Ring({ p, color, size = 84, label }: { p: number; color: string; size?: number; label: string }) {
  const r = size / 2 - 7, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="8" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={size * 0.27} fontWeight="700">{Math.round(p * 100)}</text>
    </svg>
  );
}

function pick(id: string, name: string | number, score: number): Item | null {
  const pl = getAssessment(id);
  const sc = typeof name === "number" ? pl?.scales[name] : pl?.scales.find((s) => s.name === name);
  return sc ? itemFor({ assessmentId: id, scale: sc.name, score }) : null;
}

export function sampleItems(): Item[] {
  return [pick("hogan-hds", "Bold", 88), pick("hogan-hds", "Skeptical", 82), pick("hogan-hds", "Diligent", 34), pick("eqi", 0, 72), pick("disc", 0, 78), pick("16pf", 0, 40)].filter((x): x is Item => !!x);
}

/** A row of ring cards, the way the app opens a results walkthrough. */
export function RingCards({ items, big = false }: { items: Item[]; big?: boolean }) {
  return (
    <div className={`rz-rings${big ? " big" : ""}`}>
      {items.map((i) => (
        <div key={i.key} className="rz-ring" style={{ ["--tone" as string]: tone(i.kind) }}>
          <Ring p={i.p} color={tone(i.kind)} size={big ? 96 : 76} label={`${i.scale} ${Math.round(i.p * 100)}`} />
          <b>{i.scale}</b>
          <small>{i.assessment.replace(/\s*\(.*\)/, "")}</small>
          <em>{(WORD[i.kind] ?? "")}</em>
        </div>
      ))}
    </div>
  );
}

/** Two or more scales in the box, joined by what they do to each other. */
export function ComboMap() {
  const e = explainCombination([{ assessmentId: "hogan-hds", scale: "Bold", score: 88 }, { assessmentId: "hogan-hds", scale: "Skeptical", score: 82 }]);
  if (!e) return null;
  const [a, b] = e.items;
  if (!a || !b) return null;
  return (
    <div className="rz-combo">
      <svg viewBox="0 0 520 210" className="rz-map" role="img" aria-label={`${a.scale} and ${b.scale}: ${e.headline}`}>
        <defs><linearGradient id="rzg" x1="0" x2="1"><stop offset="0" stopColor={tone(a.kind)} /><stop offset="1" stopColor={tone(b.kind)} /></linearGradient></defs>
        <path d="M150 105 C 220 40, 300 170, 370 105" fill="none" stroke="url(#rzg)" strokeWidth="5" strokeLinecap="round" strokeDasharray="2 10" />
        <circle cx="260" cy="105" r="22" fill="#0b1f3a" stroke="#fff" strokeOpacity=".3" /><text x="260" y="105" textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="20">⇄</text>
        {[[a, 90], [b, 430]].map(([it, x]) => { const i = it as Item; return (
          <g key={i.key}>
            <circle cx={x as number} cy="105" r="52" fill="rgba(255,255,255,.05)" stroke={tone(i.kind)} strokeWidth="6" />
            <text x={x as number} y="100" textAnchor="middle" fill="#fff" fontSize="26" fontWeight="700">{Math.round(i.p * 100)}</text>
            <text x={x as number} y="124" textAnchor="middle" fill="#cfe0ec" fontSize="14">{i.scale}</text>
          </g>); })}
      </svg>
      <div className="rz-head"><span className="rz-tag">{e.tone === "risk" ? "Risk" : e.tone === "power" ? "Power" : e.tone === "shadow" ? "Shadow" : "Pattern"}</span><h3>{e.headline}</h3></div>
      <p className="rz-sub">{e.sentence}</p>
      <div className="rz-areas">
        {e.areas.slice(0, 5).map((ar) => (
          <div key={ar.id} className="rz-area"><span>{ar.label}</span>
            <div className="rz-bar"><i style={{ width: `${ar.combined}%`, background: ar.combined < 55 ? "#ef6a5e" : ar.combined < 70 ? "#f2a33a" : "#19b894" }} />{ar.parts.map((p, k) => <u key={k} style={{ left: `${p.level}%`, background: k === 0 ? tone(a.kind) : tone(b.kind) }} />)}</div>
            <em>{ar.combined < 55 ? "Under strain" : ar.combined < 70 ? "Mixed" : "Working well"}</em></div>
        ))}
      </div>
      <div className="rz-coach"><div><b>Coach it</b><p>{e.coach}</p></div><div><b>Ask</b><p>{e.ask}</p></div></div>
    </div>
  );
}

/** What moves, what does not: one real scale for each kind. */
export function MoveCards() {
  const picks = (["stable", "slow", "trainable"] as const).map((mv) => {
    const prefer = { stable: "disc", slow: "neo", trainable: "eqi" }[mv];
    const trees = [...allTrees()].sort((x, y) => (x.id === prefer ? -1 : 0) - (y.id === prefer ? -1 : 0));
    for (const t of trees) {
      if (t.move !== mv) continue;
      const n = t.nodes.find((x) => !x.group && x.depth === 1) ?? t.nodes.find((x) => !x.group);
      const pl = getAssessment(t.id);
      const sc = pl?.scales.find((s) => s.name === n?.name) ?? pl?.scales[0];
      if (sc) return { mv, id: t.id, scale: sc.name, max: sc.max, min: sc.min };
    }
    return null;
  }).filter((x): x is NonNullable<typeof x> => !!x);
  const COPY = { stable: ["A preference", "Does not change. We work on how deliberately it is used, and what it does under pressure."], slow: ["A trait", "Moves slowly, if at all. We aim at what others see, not the number."], trainable: ["A skill or habit", "Moves with practice. A real target, re-measured in 6 to 8 weeks."] } as const;
  return (
    <div className="rz-moves">
      {picks.map((p) => {
        const sc = getAssessment(p.id)!.scales.find((s) => s.name === p.scale)!;
        const from = Math.round(sc.min + (sc.max - sc.min) * 0.82), to = p.mv === "trainable" ? Math.round(sc.min + (sc.max - sc.min) * 0.55) : p.mv === "slow" ? from - Math.round((sc.max - sc.min) * 0.06) : from;
        const pc = (v: number) => ((v - sc.min) / (sc.max - sc.min)) * 100;
        return (
          <div key={p.mv} className={`rz-move ${p.mv}`}>
            <span className="rz-tag">{COPY[p.mv][0]}</span>
            <h3>{p.scale}</h3><small>{catalogueItem(p.id)?.name.replace(/\s*\(.*\)/, "")}</small>
            <div className="rz-track"><i style={{ left: `${pc(from)}%` }} className="now" />{to !== from ? <><i style={{ left: `${pc(to)}%` }} className="aim" /><s style={{ left: `${Math.min(pc(from), pc(to))}%`, width: `${Math.abs(pc(from) - pc(to))}%` }} /></> : <s className="dial" style={{ left: `${pc(from) - 10}%`, width: "20%" }} />}</div>
            <p>{COPY[p.mv][1]}</p>
          </div>
        );
      })}
    </div>
  );
}

/** If this scale moved, what happens in each area of work. */
export function ImpactTiles() {
  const s = buildStory({ assessmentId: "hogan-hds", scale: "Bold", score: 88, target: 52, role: { level: "manager" } });
  return (
    <div className="rz-impact">
      <div className="rz-impact-h"><b>Bold</b><span>88 → 52</span></div>
      {s.domains.map((d) => (
        <div key={d.id} className="rz-imp">
          <span>{d.label}</span>
          <div className="rz-bar"><i style={{ width: `${d.now}%`, background: "rgba(255,255,255,.35)" }} /><i style={{ width: `${d.then}%`, background: d.delta >= 0 ? "#19b894" : "#ef6a5e", opacity: .85, height: 6, top: 10 }} /></div>
          <em className={d.delta >= 0 ? "up" : "dn"}>{d.delta >= 0 ? "▲" : "▼"} {Math.abs(d.delta)}</em>
        </div>
      ))}
      <p className="rz-note">Bars show today (grey) and the aim. ▲ better, ▼ worse, out of 100.</p>
    </div>
  );
}

/** The four layers of the coaching model, with the first steps of a session script. */
export function ModelRail() {
  const s = buildStory({ assessmentId: "hogan-hds", scale: "Bold", score: 88, target: 52, role: { level: "manager" } });
  const L = [["Relationship", "#4ad2e4"], ["Insight", "#19b894"], ["Change", "#f2a33a"], ["Transfer", "#a78bfa"]] as const;
  const steps = s.flow.slice(0, 4);
  return (
    <div className="rz-model">
      <div className="rz-layers">{L.map(([n, c], i) => <div key={n} style={{ ["--c" as string]: c }} className={i === 1 ? "on" : ""}><i>{i + 1}</i><b>{n}</b></div>)}</div>
      <ol className="rz-script">
        {steps.map((f) => (
          <li key={f.stageId}><span className="rz-min">{f.minutes}′</span><div><b>{f.label}</b><small>Ask</small><p>{f.ask}</p></div></li>
        ))}
      </ol>
    </div>
  );
}

export function CommitCard() {
  return (
    <div className="rz-commit">
      <span className="rz-tag">Commitment</span>
      <p className="rz-big">In the weekly team meeting I will <b>ask two questions before I give my view</b>, instead of opening with my answer.</p>
      <div className="rz-cm"><div><small>Signs it is working</small><span>People finish their sentences. Quiet voices speak up.</span></div><div><small>If it gets hard</small><span>If I feel the urge to jump in, I take a breath and ask “what else?”.</span></div></div>
      <div className="rz-due"><i>●</i> Check-in on Thursday 15 Jan <u>Done</u></div>
    </div>
  );
}

export function Phone({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="rz-phone" role="img" aria-label={label ?? "Screen from the app"}>
      <div className="rz-notch" />
      <div className="rz-screen">{children}</div>
    </div>
  );
}

export function PresentScreen() {
  const items = sampleItems().slice(0, 4);
  return (
    <Phone label="Present mode on a phone">
      <div className="rz-pm"><span className="rz-exit">Exit presenting</span>
        <div className="rz-pm-rail">{["Relationship", "Insight", "Change", "Transfer"].map((x, i) => <i key={x} className={i === 1 ? "on" : ""}>{x}</i>)}</div>
        <h4>Your picture</h4>
        <RingCards items={items} />
      </div>
    </Phone>
  );
}

export const COUNTS = () => {
  const trees = allTrees();
  return { assessments: trees.length, scales: trees.reduce((n, t) => n + t.nodes.filter((x) => !x.group).length, 0) };
};
