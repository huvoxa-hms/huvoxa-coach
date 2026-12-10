import Link from "next/link";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { QUESTIONNAIRES } from "@/lib/questionnaires/defs";
import { GUIDES } from "@/lib/questionnaires/guide";

export const metadata = { title: "Assessments" };
export const dynamic = "force-dynamic";

/** Instruments that are not simple questionnaires. Written to the same five questions as the guides. */
const EXTRA = [
  {
    id: "hogan", name: "Hogan HDS, HPI and MVPI (import)", mins: "Done outside the app",
    when: "When the coachee has a Hogan report from their employer or from you as an accredited practitioner.",
    measures: "Derailment risk under pressure (HDS), everyday personality (HPI) and core motives and values (MVPI).",
    looks: "The percentile scores you type in or import from the PDF, shown as bars on the Insights tab. Scores only until an approved interpretation framework is added; the app does not invent meaning.",
    use: "Pick the two or three scores that matter for the coaching goal. Ask the coachee what they recognise before you share your reading. Only use the interpretation you are accredited for.",
    links: "Shows on the coachee's Insights tab and feeds HDS 360 below.",
    where: "Coachee › Insights › Assessments", tab: "insights",
  },
  {
    id: "hds360", name: "HDS 360 (self and others)", mins: "Raters need about 10 minutes",
    when: "When the coachee's own HDS is in and you want to know how it lands on others.",
    measures: "How the coachee's self-reported derailers compare with how their manager, peers and direct reports see them.",
    looks: "A risk matrix: where self and others agree, where the coachee under- or over-rates a risk, and which gaps are blind spots.",
    use: "Start with the biggest blind spot, not the biggest score. Ask: \"What would others have to see for this to be true?\" Never share who said what.",
    links: "Raters get a private link. Only grouped results are shown. Results appear on the coachee's Insights tab.",
    where: "Coachee › Insights › HDS 360", tab: "insights", extra: "/360",
  },
];

const FEEDBACK = [
  ["Ask first", "Before showing anything, ask: \"What do you expect this to say about you?\" People accept results they predicted."],
  ["Show one thing", "Open with the single finding that links to their goal. Do not walk through every bar."],
  ["Explore", "Use the starter question shown under each result. Listen for what they recognise and what surprises them."],
  ["Commit", "End with one experiment. Press Give to coachee under the result and it lands in their app with a reason."],
];

const START = [
  ["Starting with a new coachee", "needs-analysis", "Shows where they want to grow and how ready they are."],
  ["Work is crowding out life", "wheel-of-life", "Shows the whole person in one picture."],
  ["Nothing is changing", "change-readiness", "Shows what is blocking action."],
  ["They seem tired or stretched", "energy-check", "Shows whether to ask for less."],
  ["Adapting how you coach them", "working-style", "Shows pace, structure and people focus."],
];

export default async function Page() {
  const { name } = await requireCoach();
  const qs = QUESTIONNAIRES;
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Understand</span><h1>Assessments</h1>
        <p className="lead">Every instrument in one place: what it tells you, what the result looks like, how to talk about it, and what it hands your coachee to do. You send them from a coachee&apos;s <b>Insights</b> tab.</p></div>

      <div className="panel"><h2>Which one should I use?</h2>
        <div className="grid">{START.map(([when, id, why]) => (
          <a key={id} href={`#${id}`} className="card" style={{ textDecoration: "none", color: "inherit" }}><span className="eyebrow">{when}</span><h3>{QUESTIONNAIRES.find((q) => q.id === id)?.name ?? id}</h3><p className="note" style={{ margin: "6px 0 0" }}>{why}</p></a>
        ))}</div></div>

      <div className="panel"><h2>How to give feedback on any result</h2>
        <p className="note">Four steps, in this order. The result opens the conversation; it does not end it.</p>
        <div className="grid">{FEEDBACK.map(([t, d], i) => (<div key={t} className="card"><span className="eyebrow">Step {i + 1}</span><h3>{t}</h3><p className="note" style={{ margin: "6px 0 0" }}>{d}</p></div>))}</div></div>

      {qs.map((q) => {
        const g = GUIDES[q.id];
        if (!g) return null;
        return (
          <div className="panel" id={q.id} key={q.id}>
            <span className="eyebrow">Questionnaire · about {q.minutes} minutes</span><h2>{q.name}</h2>
            <p className="lead">{q.purpose}</p>
            <Detail rows={[["When to use it", g.when], ["What it measures", g.measures], ["What the result looks like", g.looks], ["How you use it", g.use], ["Where it goes next", g.links], ["Good to know", q.caveat]]} />
            <p className="note" style={{ marginTop: 12 }}>Where: a coachee&apos;s <b>Insights</b> tab › &quot;Ask coachee to complete&quot;.</p>
          </div>
        );
      })}

      {EXTRA.map((x) => (
        <div className="panel" id={x.id} key={x.id}>
          <span className="eyebrow">{x.mins}</span><h2>{x.name}</h2>
          <Detail rows={[["When to use it", x.when], ["What it measures", x.measures], ["What the result looks like", x.looks], ["How you use it", x.use], ["Where it goes next", x.links]]} />
          <p className="note" style={{ marginTop: 12 }}>Where: {x.where}.</p>
        </div>
      ))}
      <p className="note">Your own questions and assessments live in <Link href="/library">the library</Link>. New to coaching with data? Read the <Link href="/guide">coaching guide</Link>.</p>
    </Shell>
  );
}

function Detail({ rows }: { rows: string[][] }) {
  return (
    <dl style={{ display: "grid", gridTemplateColumns: "minmax(120px, 190px) 1fr", gap: "10px 18px", margin: 0 }}>
      {rows.map(([k, v]) => (<div key={k} style={{ display: "contents" }}><dt className="eyebrow" style={{ margin: 0, paddingTop: 3 }}>{k}</dt><dd style={{ margin: 0 }}>{v}</dd></div>))}
    </dl>
  );
}
