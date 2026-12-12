import Link from "next/link";
import Shell from "@/components/Shell";
import AssessmentCard from "@/components/AssessmentCard";
import { requireCoach } from "@/lib/auth/session";
import { CATALOGUE } from "@/lib/assessments/catalogue";

export const metadata = { title: "Assessments" };
export const dynamic = "force-dynamic";

const FEEDBACK = [
  ["Ask first", "Before showing anything, ask: \"What do you expect this to say about you?\" People accept results they predicted."],
  ["Show one thing", "Open with the single finding that links to their goal. Do not walk through every bar."],
  ["Explore", "Use the questions shown with each example. Listen for what they recognise and what surprises them."],
  ["Commit", "End with one experiment. Press Give to coachee under a questionnaire result and it lands in their app with a reason."],
];

export default async function Page() {
  const { name } = await requireCoach();
  const groups: [string, string, typeof CATALOGUE][] = [
    ["Questionnaires", "Your coachee answers these in their own app.", CATALOGUE.filter((c) => c.kind === "questionnaire")],
    ["Assessments", "Done outside the app. You upload the report; the numbers become charts and rounds you can compare.", CATALOGUE.filter((c) => c.kind === "assessment")],
    ["Feedback from others", "Raters around the coachee answer.", CATALOGUE.filter((c) => c.kind === "360")],
  ];
  return (
    <Shell name={name}>
      <div className="sub-nav" role="tablist" aria-label="Assessments"><Link href="/assessments" className="sub-t on">Assessments</Link><Link href="/assessments/template" className="sub-t">Report templates</Link></div>
      <div className="pagehead"><span className="eyebrow">Understand</span><h1>Assessments</h1>
        <p className="lead">{CATALOGUE.length} tools in one list. Open any card to see what it measures and an <b>example of the result you will get</b>. To use one, open a coachee and go to their Insights tab. Any tool can be used again and again, for example before and after coaching.</p></div>
      {groups.map(([title, lead, items]) => (
        <section key={title}><h2>{title}</h2><p className="note">{lead}</p>
          <div className="agrid">{items.map((it) => <AssessmentCard key={it.id} item={it}><Link className="btn ghost" href="/coachees">Use with a coachee</Link></AssessmentCard>)}</div></section>
      ))}
      <div className="panel"><h2>How to give feedback on any result</h2>
        <p className="note">Four steps, in this order. The result opens the conversation; it does not end it.</p>
        <div className="grid">{FEEDBACK.map(([t, d], i) => (<div key={t} className="card"><span className="eyebrow">Step {i + 1}</span><h3>{t}</h3><p className="note" style={{ margin: "6px 0 0" }}>{d}</p></div>))}</div></div>
      <p className="note">Not on the list? Add your own tool in <Link href="/library">the library</Link>. New to coaching with data? Read the <Link href="/guide">coaching guide</Link>.</p>
    </Shell>
  );
}
