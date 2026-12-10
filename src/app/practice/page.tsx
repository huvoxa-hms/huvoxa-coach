import Link from "next/link";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { Lines } from "@/components/charts";
import { coachGrowth } from "@/lib/progress/service";

export const metadata = { title: "Grow as a coach" };
export const dynamic = "force-dynamic";

const TILES = [
  { href: "/competencies", t: "Competencies", d: "Choose the framework you coach against and rate yourself. See where to stretch." },
  { href: "/supervision", t: "Supervision", d: "Invite a supervisor and share only what you choose, de-identified." },
  { href: "/models", t: "Your coaching models", d: "Build your own model with stages and prompts, and use it with any coachee." },
  { href: "/library", t: "Assessment library", d: "Hogan and other assessments: what they measure and how to use the results." },
  { href: "/practice/face", t: "Practice partner face", d: "Try the face your coachees talk to when they rehearse a hard conversation by voice." },
  { href: "/guide", t: "Coaching guide", d: "Types of coaching, how a session flows, which questionnaire to start with." },
];

export default async function Page() {
  const { actor, name } = await requireCoach();
  const growth = await coachGrowth(getDb(), actor.userId);
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">My practice</span><h1>Grow as a coach</h1>
        <p className="lead">Your own development, kept separate from your coachees. Everything here is about you and your craft.</p></div>
      <div className="grid">{TILES.map((x) => <Link key={x.href} href={x.href} className="card" style={{ textDecoration: "none", color: "inherit" }}><h3>{x.t}</h3><p className="note" style={{ margin: "6px 0 0" }}>{x.d}</p></Link>)}</div>
      {growth.length > 1 ? (
        <div className="panel" style={{ marginTop: 20 }}><h2>Your coaching over time</h2>
          <p className="note">Counted by rule from your session transcripts. Open questions up and coach talk down usually mean more room for the coachee.</p>
          <Lines labels={growth.map((g) => g.label)} max={100} unit="%" series={[{ name: "Open questions", values: growth.map((g) => g.openPct) }, { name: "Coach talk share", values: growth.map((g) => g.coachTalkPct), dashed: true }]} />
        </div>
      ) : null}
    </Shell>
  );
}
