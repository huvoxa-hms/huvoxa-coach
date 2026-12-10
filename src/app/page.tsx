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
      <section className="mk-hero" style={{ position: "relative" }}>
        <div className="mk-hero-glow" aria-hidden="true" />
        <div className="mk-w">
          <div>
            <span className="mk-eyebrow">The coaching workspace</span>
            <h1>Turn every session into <em>lasting change.</em></h1>
            <p className="mk-lead">Prepare in minutes. Be fully present in the room. Keep your coachee moving between sessions. Prove it worked. One place for all of it, and a voice partner who lets them rehearse the conversation they dread.</p>
            <div className="mk-btns">
              <Link className="mk-btn p" href="/contact?kind=coach_access">Request access</Link>
              <Link className="mk-btn" href="#journey">See it in action</Link>
            </div>
          </div>
          <div className="mk-stage">
            <HeroFace />
            <div className="mk-chip"><b>Meet Sam.</b> A made-up person your coachee practises the hard conversation with, out loud.</div>
          </div>
        </div>
      </section>

      <div className="mk-marq" aria-hidden="true"><div>{[...words, ...words].map((w, i) => <span key={i}>{w}</span>)}</div></div>

      <section className="mk-sec" id="journey">
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">The whole journey</span><h2>Four moments. One workspace.</h2><p className="mk-lead">Coaching does not happen only in the session. Huvoxa Coach is there before, during, after and in between.</p></Reveal>
          <Reveal delay={100}><div style={{ marginTop: 26 }}><Journey /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal>
            <div className="mk-nums">
              <div><div className="mk-big">{qs.length}</div><span>ready-to-send questionnaires</span></div>
              <div><div className="mk-big">{tools.length}</div><span>assessments you can bring results from</span></div>
              <div><div className="mk-big">{ACTIVITIES.length}</div><span>between-session activities</span></div>
              <div><div className="mk-big">{COACHING_MODELS.length}</div><span>coaching models, or build your own</span></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ background: "rgba(74,210,228,.04)", borderBlock: "1px solid var(--line)" }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Insight from day one</span><h2>Send a questionnaire. Walk in with the first goal.</h2><p className="mk-lead">Your coachee completes it on their phone. You get a chart, a plain-language reading and the questions it opens up. Try them.</p></Reveal>
          <Reveal delay={100}><div style={{ marginTop: 26 }}><LibraryShowcase items={qs} /></div></Reveal>
          <Reveal><p style={{ marginTop: 18 }}>Plus results from {tools.length} assessments, a 360 round, and {ACTIVITIES.length} activities to set between sessions. <Link href="/library" style={{ color: "var(--accent)" }}>Browse the whole library →</Link></p></Reveal>
        </div>
      </section>

      <section className="mk-sec">
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">A method that guides you</span><h2>Always know what the work needs next.</h2><p className="mk-lead">Every coachee sits somewhere on four layers. The app shows where, and what to do about it.</p></Reveal>
          <Reveal delay={100}>
            <div className="mk-ladder">
              <div><span className="n">1</span><div><h3>Relationship</h3><p>Trust and an agreement on what this is for.</p></div></div>
              <div><span className="n">2</span><div><h3>Insight</h3><p>Seeing the pattern, with assessments and feedback as evidence.</p></div></div>
              <div><span className="n">3</span><div><h3>Change</h3><p>Small experiments and commitments between sessions.</p></div></div>
              <div><span className="n">4</span><div><h3>Transfer</h3><p>Making it stick at work, and proving it.</p></div></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" id="practice" style={{ background: "rgba(74,210,228,.04)", borderBlock: "1px solid var(--line)" }}>
        <div className="mk-w mk-split">
          <Reveal><ChatDemo /></Reveal>
          <Reveal delay={120}>
            <span className="mk-eyebrow">The practice partner</span>
            <h2>Rehearse it out loud before it counts.</h2>
            <p className="mk-lead">The feedback conversation. The &ldquo;no&rdquo; to the boss. The team announcement. Your coachee talks it through with a character you design, in the mood you choose, any time you allow. You get the transcript for your next session.</p>
            <ul className="mk-ticks"><li>You design the character, mood and voice</li><li>You set how often and how long</li><li>They get short, practical feedback at the end</li></ul>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec">
        <div className="mk-w mk-split">
          <Reveal delay={80}><PhoneApp /></Reveal>
          <Reveal>
            <span className="mk-eyebrow">Their own app</span>
            <h2>Coaching that lives in their pocket.</h2>
            <p className="mk-lead">Your name, your colours, your welcome. Goals, experiments, reflections, reminders and messages, installed on their phone and opened with a fingerprint. They bring more to your sessions because they have been doing the work all week.</p>
            <div className="mk-btns"><Link className="mk-btn" href="/for-coachees">See the coachee experience</Link></div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Proof, not promises</span><h2>Show the change. Let them choose who sees it.</h2></Reveal>
          <div className="mk-grid">
            <Reveal><div className="mk-card"><h3>Confidence over time</h3><p>Your coachee rates their own confidence in the goal. You both watch it climb.</p><div style={{ fontSize: 34, color: "var(--accent)", letterSpacing: 2, marginTop: 8 }}>▁▂▃▄▆▇</div></div></Reveal>
            <Reveal delay={80}><div className="mk-card"><h3>Before and after</h3><p>Repeat any questionnaire or assessment and see the movement side by side.</p></div></Reveal>
            <Reveal delay={160}><div className="mk-card"><h3>Sponsor reports</h3><p>The person paying for the coaching gets a progress report. Your coachee approves every section first.</p></div></Reveal>
          </div>
        </div>
      </section>

      <div className="mk-w">
        <Reveal>
          <div className="mk-cta-band">
            <h2>Coach better. Prove it.</h2>
            <p>Ask for access and we will set you up personally, with credits to try everything and your first coachee in a short call.</p>
            <div className="mk-btns" style={{ justifyContent: "center" }}>
              <Link className="mk-btn p" href="/contact?kind=coach_access">Request access</Link>
              <Link className="mk-btn" href="/contact?kind=find_coach">I am looking for a coach</Link>
            </div>
          </div>
        </Reveal>
      </div>
    </MkShell>
  );
}
