import { getDb } from "@/lib/db";
import { sponsorSummary } from "@/lib/sponsor/service";
import { Lines } from "@/components/charts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Coaching progress", robots: { index: false, follow: false } };
const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Read-only sponsor page. It shows progress counts and the goal only: no session content, notes, assessments or names. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = await sponsorSummary(getDb(), token);
  if (!s) return <main className="wrap"><h1>This link is not valid</h1><p className="lead">It may have expired or been switched off. Ask the coach for a new one.</p></main>;
  return (
    <main className="wrap">
      <h1>Coaching progress</h1>
      <p className="lead">A summary shared with the coachee&apos;s agreement. It holds no session content. Valid until {fmt(s.expiresAt)}.</p>
      <div className="panel"><h2>Goal</h2>{s.goal ? <p>{s.goal}</p> : <p className="note">No goal recorded yet.</p>}
        {s.confidence.length > 1 ? <><h3>Coachee&apos;s confidence in reaching it (0 to 10)</h3><Lines labels={s.confidence.map((r) => fmt(r.at))} series={[{ name: "Confidence", values: s.confidence.map((r) => r.rating) }]} max={10} /></> : null}
      </div>
      <div className="panel"><h2>Activity</h2>
        <p>{s.sessionsHeld} sessions held. {s.experiments.kept} experiments kept, {s.experiments.notKept} not kept, {s.experiments.open} open. {s.activities.done} of {s.activities.total} between-session activities done.</p>
      </div>
    </main>
  );
}
