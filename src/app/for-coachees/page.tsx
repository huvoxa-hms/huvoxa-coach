import Link from "next/link";
import MkShell from "@/components/mk/MkShell";
import Reveal from "@/components/mk/Reveal";
import PhoneApp from "@/components/mk/PhoneApp";
import ChatDemo from "@/components/mk/ChatDemo";

export const metadata = { title: "For coachees", description: "Your own coaching space on your phone, a voice partner to practise with, and a way to find the right coach.", robots: { index: true, follow: true } };

export default function Page() {
  return (
    <MkShell>
      <section className="mk-hero">
        <div className="mk-w">
          <Reveal>
            <span className="mk-eyebrow">For coachees</span>
            <h1>The change happens <em>between</em> the sessions.</h1>
            <p className="mk-lead">Your coach gives you your own space: your goals, your experiments, your reflections, and a practice partner for the conversation you are dreading. Private by default. Yours to use all week.</p>
            <div className="mk-btns"><Link className="mk-btn p" href="/contact?kind=find_coach">Find me a coach</Link><Link className="mk-btn" href="#steps">How finding a coach works</Link></div>
          </Reveal>
          <Reveal delay={120}><PhoneApp /></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ background: "rgba(74,210,228,.04)", borderBlock: "1px solid var(--line)" }}>
        <div className="mk-w mk-split">
          <Reveal><ChatDemo /></Reveal>
          <Reveal delay={100}>
            <span className="mk-eyebrow">Practice partner</span><h2>Say it out loud first.</h2>
            <p className="mk-lead">Pick a character, take a breath and talk it through. No audience, no pressure. Afterwards you get a few practical pointers, and your coach can pick it up with you at your next session.</p>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" id="steps">
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Looking for a coach?</span><h2>Three steps, no sales call.</h2></Reveal>
          <div className="mk-grid">
            <Reveal><div className="mk-card hl"><span className="n">Step 1</span><h3>Tell us what you need</h3><p>Your goal, your city or country, your language, and whether you prefer online or in person.</p></div></Reveal>
            <Reveal delay={80}><div className="mk-card hl"><span className="n">Step 2</span><h3>We reply personally</h3><p>A person reads your request and sends options that fit. Your details are shared with a coach only when you say yes.</p></div></Reveal>
            <Reveal delay={160}><div className="mk-card hl"><span className="n">Step 3</span><h3>Meet and begin</h3><p>Choose the coach you click with. Your own space is ready before your first session.</p></div></Reveal>
          </div>
          <div className="mk-btns"><Link className="mk-btn p" href="/contact?kind=find_coach">Find me a coach</Link></div>
        </div>
      </section>
    </MkShell>
  );
}
