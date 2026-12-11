import { redirect } from "next/navigation";
import MkShell from "@/components/mk/MkShell";
import { demoEnter } from "@/app/actions/demo";
import { DEMO_COACH_EMAIL, DEMO_COACHEE_EMAIL } from "@/lib/demo/access";

export const metadata = { title: "Try the demo", robots: { index: false, follow: false } };

async function coachGo() { "use server"; const r = await demoEnter(DEMO_COACH_EMAIL); redirect(r.to ?? "/demo?error=1"); }
async function coacheeGo() { "use server"; const r = await demoEnter(DEMO_COACHEE_EMAIL); redirect(r.to ?? "/demo?error=1"); }

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <MkShell>
      <section className="mk-hero"><div className="mk-w" style={{ gridTemplateColumns: "1fr" }}>
        <span className="mk-eyebrow">Try it yourself</span>
        <h1>Two sides. <em>One tap each.</em></h1>
        <p className="mk-lead">No password, no email link. Everything inside is made up, so click anything. Start as the coach, then open the coachee side to see what your client gets.</p>
        {error ? <div className="alert bad" role="alert">The demo is not available right now. Please try again in a minute.</div> : null}
      </div></section>
      <section className="mk-sec" style={{ paddingTop: 0 }}><div className="mk-w">
        <div className="dm-grid">
          <form action={coachGo} className="dm-card">
            <span className="rz-tag">Coach</span><h2>The coach&apos;s app</h2>
            <p>One coachee with Hogan HDS, HPI and MBTI results, the Working Style and Wheel of Life questionnaires, three finished sessions with debriefs, and the results walkthrough.</p>
            <button className="mk-btn p">Open as coach</button>
          </form>
          <form action={coacheeGo} className="dm-card">
            <span className="rz-tag">Coachee</span><h2>The coachee&apos;s phone app</h2>
            <p>The same coachee&apos;s view. Open <b>Practice</b> and talk to Sam, the AI practice partner, and watch the key points appear as you speak.</p>
            <button className="mk-btn p">Open as coachee</button>
          </form>
        </div>
        <p className="note" style={{ textAlign: "center", marginTop: 22 }}>You can also sign in at the login page with {DEMO_COACH_EMAIL} or {DEMO_COACHEE_EMAIL}. The demo resets every night.</p>
      </div></section>
    </MkShell>
  );
}
