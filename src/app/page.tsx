import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import MkShell from "@/components/mk/MkShell";
import HeroFace from "@/components/mk/HeroFace";
import Reveal from "@/components/mk/Reveal";
import Journey from "@/components/mk/Journey";
import LibraryShowcase from "@/components/mk/LibraryShowcase";
import PhoneApp from "@/components/mk/PhoneApp";
import ChatDemo from "@/components/mk/ChatDemo";
import { RingCards, sampleItems, ComboMap, CommitCard } from "@/components/mk/ResultsShow";
import { getAuth } from "@/lib/auth";
import { CATALOGUE } from "@/lib/assessments/catalogue";
import { ACTIVITIES } from "@/lib/model/activities";
import { COACHING_MODELS } from "@/lib/model/coaching-models";

export const metadata = {
  title: "Huvoxa Coach: turn every session into lasting change",
  description: "One workspace for the whole coaching journey: preparation, sessions, the work between sessions, and proof of progress. With a voice practice partner for hard conversations.",
  robots: { index: true, follow: true },
};
export const dynamic = "force-dynamic";

export default async function Home() {
  const s = await getAuth().api.getSession({ headers: await headers() }).catch(() => null);
  if (s) redirect("/dashboard");
  const qs = CATALOGUE.filter((c) => c.kind === "questionnaire");
  const tools = CATALOGUE.filter((c) => c.kind === "assessment");
  const words = [...qs.map((q) => q.name), ...ACTIVITIES.map((a) => a.title), ...tools.slice(0, 10).map((t) => t.name), ...COACHING_MODELS.map((m) => m.name)];
  return (
    <MkShell>
      <section className="mk-hero">
        <div className="mk-w">
          <div>
            <span className="mk-eyebrow">The coaching workspace</span>
            <h1>The session is one hour. <em>The change is the other 167.</em></h1>
            <p className="mk-lead">Huvoxa Coach carries your coaching through the whole week: preparation for you, an app for your coachee, and an AI coach that rehearses their hardest conversations with them, out loud.</p>
            <div className="mk-btns">
              <Link className="mk-btn p" href="/demo">Try the demo</Link>
              <Link className="mk-btn" href="/contact?kind=coach_access">Ask for access</Link>
            </div>
          </div>
          <div className="mk-stage">
            <HeroFace />
            <div className="mk-chip"><b>Meet Sam.</b> An AI character your coachee practises the hard conversation with.</div>
          </div>
        </div>
      </section>

      <div className="mk-marq" aria-hidden="true"><div>{[...words, ...words].map((w, i) => <span key={i}>{w}</span>)}</div></div>

      <section className="mk-sec" id="journey">
        <div className="mk-w">
          <Reveal><h2 style={{ maxWidth: "14ch" }}>Before. During. After. Between.</h2><p className="mk-lead">Most tools stop when the session ends. This one is working the other 167 hours too.</p></Reveal>
          <Reveal delay={100}><div className="isl" style={{ marginTop: 40 }}><Journey /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" id="ai-coach" style={{ paddingTop: 0 }}>
        <div className="mk-w mx-split">
          <Reveal>
            <span className="mk-eyebrow">The AI coach</span>
            <h2>A coach for the conversation they dread.</h2>
            <p className="mk-lead">Your coachee picks the situation and who they are talking to, then speaks. Sam pushes back like the real person would. When they stop, the AI coach gives short, practical feedback on what worked and what to try next.</p>
            <ul className="mk-ticks"><li>Any time of day, from their phone</li><li>You choose the characters, the mood and how often</li><li>You get the transcript, so your next session starts where they left off</li></ul>
          </Reveal>
          <Reveal delay={120}><div className="isl" style={{ padding: "clamp(18px,3vw,36px)" }}><div className="mk-stage" style={{ aspectRatio: "16 / 10", boxShadow: "none", marginBottom: 14 }}><HeroFace /></div><ChatDemo /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" id="results" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">New: results walkthrough</span><h2 style={{ maxWidth: "17ch" }}>A score is a number. A conversation is the change.</h2><p className="mk-lead">Bring in any of {tools.length} assessments. Every scale becomes a picture, a plain read on what it does at work and a commitment your coachee can keep.</p></Reveal>
          <Reveal delay={80}><div className="isl" style={{ marginTop: 34 }}><RingCards items={sampleItems()} big /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w mx-split">
          <Reveal>
            <span className="mk-eyebrow">Combination explainer</span>
            <h2>Drop two scales in. See what they do together.</h2>
            <p className="mk-lead">Confident and distrustful is a different story from confident alone. The app shows how scales reinforce, offset or collide, where it lands at work and what to ask.</p>
            <div className="mk-btns"><Link className="mk-btn p" href="/results">See the walkthrough</Link></div>
          </Reveal>
          <Reveal delay={120}><div className="isl"><ComboMap /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w mx-split">
          <Reveal delay={80}><div className="isl"><CommitCard /></div></Reveal>
          <Reveal>
            <span className="mk-eyebrow">Present mode</span>
            <h2>Turn the screen. The room is theirs.</h2>
            <p className="mk-lead">One tap hides your notes and scripts and shows your coachee the clean picture. Every result ends in a small, specific commitment that comes back at the check-in.</p>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><h2 style={{ maxWidth: "16ch" }}>Walk in with the first goal already on the table.</h2><p className="mk-lead">Send a questionnaire from the library. Your coachee answers on their phone. You get a chart, a plain reading and the questions worth asking.</p></Reveal>
          <Reveal delay={100}><div className="isl" style={{ marginTop: 40 }}><LibraryShowcase items={qs} /></div></Reveal>
          <Reveal>
            <div className="mx-nums" style={{ marginTop: 56 }}>
              <div><div className="v">{qs.length}</div><span>questionnaires, ready to send</span></div>
              <div><div className="v">{tools.length}</div><span>assessments you can bring results from</span></div>
              <div><div className="v">{ACTIVITIES.length}</div><span>activities for between sessions</span></div>
              <div><div className="v">{COACHING_MODELS.length}</div><span>coaching models, or build your own</span></div>
            </div>
            <p style={{ marginTop: 18 }}><Link href="/library" style={{ color: "var(--accent)", fontWeight: 600 }}>Open the library →</Link></p>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w mx-split">
          <Reveal delay={80}><div className="isl" style={{ display: "grid", placeItems: "center" }}><PhoneApp /></div></Reveal>
          <Reveal>
            <span className="mk-eyebrow">Their own app</span>
            <h2>Their coaching, in their pocket.</h2>
            <p className="mk-lead">Your name, your colours, your welcome. Goals, experiments, reflections, reminders, messages and the AI coach, installed on their phone and opened with a fingerprint.</p>
            <p className="mk-lead">Coachees who have been doing the work all week walk into your session with something to talk about.</p>
            <div className="mk-btns"><Link className="mk-btn p" href="/for-coachees">See their side</Link></div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><p className="mx-big">Show the change. <em>They choose who sees it.</em></p></Reveal>
          <Reveal delay={60}><p className="mk-lead" style={{ marginTop: 18 }}>Built on what the global coaching studies say works. <Link href="/for-coaches#research" style={{ color: "var(--accent)", fontWeight: 600 }}>See the research →</Link></p></Reveal>
          <Reveal delay={100}>
            <div style={{ marginTop: 40 }}>
              <div className="mx-row"><span className="n">↗</span><h3>Confidence, measured</h3><p>Your coachee rates how confident they feel about their goal. You both watch the line climb, session after session.</p></div>
              <div className="mx-row"><span className="n">⇄</span><h3>Before and after</h3><p>Repeat any questionnaire or assessment and see the movement side by side.</p></div>
              <div className="mx-row"><span className="n">✓</span><h3>Reports for sponsors</h3><p>The person paying gets a clear progress report. Your coachee approves every section before it goes anywhere.</p></div>
              <div className="mx-row"><span className="n">◉</span><h3>What others notice</h3><p>Ask the manager and the team what has changed, every six weeks. Their words sit beside the numbers, because that is the proof a sponsor believes.</p></div>
              <div className="mx-row"><span className="n">▦</span><h3>Your whole practice at a glance</h3><p>Sessions held, experiments kept and confidence movement across every coachee, so you can say what your coaching does, in one line.</p></div>
            </div>
          </Reveal>
        </div>
      </section>

      <div className="mk-w" style={{ paddingBottom: 80 }}>
        <Reveal>
          <div className="mx-cta">
            <h2>Coach better. Prove it.</h2>
            <p>Open the demo in one tap, no password. When you are ready, ask for access and we set you up personally, with credits to try everything and your first coachee in a short call.</p>
            <div className="mk-btns" style={{ justifyContent: "center" }}>
              <Link className="mk-btn p" href="/demo">Try the demo</Link>
              <Link className="mk-btn" href="/contact?kind=coach_access">Ask for access</Link>
              <Link className="mk-btn" href="/contact?kind=find_coach">I am looking for a coach</Link>
            </div>
          </div>
        </Reveal>
      </div>
    </MkShell>
  );
}
