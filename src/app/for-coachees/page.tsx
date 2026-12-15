import Link from "next/link";
import MkShell from "@/components/mk/MkShell";
import Reveal from "@/components/mk/Reveal";
import PhoneApp from "@/components/mk/PhoneApp";
import HeroFace from "@/components/mk/HeroFace";
import SlideTalk from "@/components/mk/SlideTalk";
import ChatDemo from "@/components/mk/ChatDemo";

export const metadata = { title: "For coachees", description: "Your coach in the room, and an AI coach in your pocket to practise the hard conversations with.", robots: { index: true, follow: true } };

export default function Page() {
  return (
    <MkShell>
      <section className="mk-hero">
        <div className="mk-w">
          <Reveal>
            <span className="mk-eyebrow">For coachees</span>
            <h1>A coach in the room. <em>Another in your pocket.</em></h1>
            <p className="mk-lead">Between sessions is where change happens. Your coach gives you an app with your goals, your experiments and an AI coach you can practise the hard conversations with, whenever you need to.</p>
            <div className="mk-btns"><Link className="mk-btn p" href="/demo">See the app</Link><Link className="mk-btn" href="/contact?kind=find_coach">Find me a coach</Link></div>
          </Reveal>
          <div className="mk-stage"><HeroFace /><div className="mk-chip"><b>Say it out loud first.</b> Then say it for real.</div></div>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal>
            <div className="isl">
              <div className="mx-split">
                <div>
                  <span className="mk-eyebrow">Your AI coach</span>
                  <h2>Practise the conversation before it counts.</h2>
                  <p className="mk-lead">Pick the situation. Pick who you are talking to. Then just talk. They answer like a real person would, and when you stop, your AI coach tells you what worked and what to try next.</p>
                  <ul className="mk-ticks"><li>The feedback you have been avoiding</li><li>Saying no to your boss</li><li>Announcing the change to your team</li></ul>
                </div>
                <div><ChatDemo /></div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w mx-split">
          <Reveal><div className="isl" style={{ display: "grid", placeItems: "center" }}><PhoneApp /></div></Reveal>
          <Reveal delay={100}>
            <span className="mk-eyebrow">Your app</span>
            <h2>Everything for your goal, in one place.</h2>
            <p className="mk-lead">Your goal, this week&rsquo;s experiment, your reflections, the questionnaires your coach sends and a direct line to your coach. It installs on your phone like any app and opens with a fingerprint.</p>
            <p className="mk-lead">It is yours. You choose what your coach sees.</p>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" id="present" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Your presentation</span><h2 style={{ maxWidth: "18ch" }}>Bring your deck. Sam talks it through with you.</h2><p className="mk-lead">Upload your presentation as a PDF and talk it through out loud. When Sam discusses something on slide 3, your deck turns to slide 3. She marks it up as she speaks, and the key points collect on the right, ready for the real room.</p></Reveal>
          <Reveal delay={100}><div style={{ marginTop: 34 }}><SlideTalk /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><h2 style={{ maxWidth: "16ch" }}>A week with your coaching.</h2><p className="mk-lead">You always know what is next, and it takes minutes, not hours.</p></Reveal>
          <Reveal delay={80}>
            <div style={{ marginTop: 30 }}>
              <div className="mx-row"><span className="n">1</span><h3>Open the app. One next step.</h3><p>Your goal and the one thing to do now, such as this week&rsquo;s experiment.</p></div>
              <div className="mx-row"><span className="n">2</span><h3>Try something small.</h3><p>&ldquo;If this happens, I will do that.&rdquo; Agreed with your coach, so it fits your real week.</p></div>
              <div className="mx-row"><span className="n">3</span><h3>Say the hard thing out loud first.</h3><p>Rehearse the conversation with Sam, then walk into the real one ready.</p></div>
              <div className="mx-row"><span className="n">4</span><h3>See yourself moving.</h3><p>Your confidence line, the experiments you kept and what others begin to notice.</p></div>
              <div className="mx-row"><span className="n">5</span><h3>You decide who sees what.</h3><p>Your coach sees what you share. A sponsor sees only the parts you approve.</p></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" id="research" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Built on the research</span><h2 style={{ maxWidth: "18ch" }}>What the research says helps. And what you get.</h2><p className="mk-lead">We read what the coaching studies say makes the difference for the person being coached. Then we built your app around it.</p></Reveal>
          <Reveal delay={80}>
            <div style={{ marginTop: 30 }}>
              <div className="mx-row"><span className="n">1</span><h3>The work between sessions matters.</h3><p>Research on the coaching relationship finds that it matters most early on, which is why the days in between count. <a href="https://radar.brookes.ac.uk/radar/items/830b5e4a-e3ad-4e27-92d0-1d80ccba82b9/1" target="_blank" rel="noreferrer">Working-alliance study</a>. <b>You have your goal, an experiment and your coach in your pocket all week.</b></p></div>
              <div className="mx-row"><span className="n">2</span><h3>A specific plan beats a good intention.</h3><p>A 2026 study of coaching found that concrete, actionable plans are what carry the change. <a href="https://www.apa.org/pubs/highlights/spotlight/coaching-actionable-planning.html" target="_blank" rel="noreferrer">APA summary</a>. <b>Every experiment is an &ldquo;if this happens, I will do that&rdquo;, small enough to fit your real week.</b></p></div>
              <div className="mx-row"><span className="n">3</span><h3>Rehearsing out loud helps.</h3><p>Trials of AI in coaching point to rehearsal, reflection and follow-through as where it helps most, with the human coach leading. <a href="https://peoplemanagingpeople.com/performance-management/ai-coaching-results/" target="_blank" rel="noreferrer">2026 trial</a>. <b>Sam lets you say the hard thing out loud first. Your coach stays your coach.</b></p></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><h2 style={{ maxWidth: "16ch" }}>Looking for a coach?</h2></Reveal>
          <Reveal delay={80}>
            <div style={{ marginTop: 30 }}>
              <div className="mx-row"><span className="n">1</span><h3>Tell us what you need.</h3><p>Your goal, your country and city, and whether you prefer online or in person.</p></div>
              <div className="mx-row"><span className="n">2</span><h3>We find the right coach.</h3><p>We reply personally with a coach who fits.</p></div>
              <div className="mx-row"><span className="n">3</span><h3>You start with everything ready.</h3><p>Your app, your first questionnaire and your AI coach are waiting.</p></div>
            </div>
          </Reveal>
        </div>
      </section>

      <div className="mk-w" style={{ paddingBottom: 80 }}>
        <Reveal><div className="mx-cta"><h2>Start with a coach who fits.</h2><div className="mk-btns" style={{ justifyContent: "center", marginTop: 22 }}><Link className="mk-btn p" href="/contact?kind=find_coach">Request a coach</Link><Link className="mk-btn" href="/demo">See the app first</Link></div></div></Reveal>
      </div>
    </MkShell>
  );
}
