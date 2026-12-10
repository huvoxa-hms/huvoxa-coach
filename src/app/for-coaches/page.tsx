import Link from "next/link";
import MkShell from "@/components/mk/MkShell";
import Reveal from "@/components/mk/Reveal";
import { COACHING_MODELS } from "@/lib/model/coaching-models";

export const metadata = { title: "For coaches", description: "Everything a coach needs around the conversation: preparation, sessions, debriefs, between-session work, your own branding and proof of progress.", robots: { index: true, follow: true } };

const MOMENTS = [
  ["Prepare", "Your briefing, ready", "Commitments kept, patterns that keep showing up, and the question worth opening with. A plan that follows the four layers, and a calendar invite for both of you when you book."],
  ["Present", "Be in the room, not on your notes", "Your coachee agrees on their own phone, you tag the moments that matter, and a transcript is waiting afterwards. You coach. We remember."],
  ["Follow through", "Debrief and recap in minutes", "A first-draft debrief on what you covered and what you missed, and a recap in your voice for your coachee. You edit, you approve, you send."],
  ["Sustain", "Momentum between sessions", "Experiments, activities, reflections, reminders and messages in your coachee's own app. You are told when someone has gone quiet."],
] as const;

export default function Page() {
  return (
    <MkShell>
      <section className="mk-hero" style={{ paddingBottom: 10 }}>
        <div className="mk-w" style={{ gridTemplateColumns: "1fr" }}>
          <Reveal>
            <span className="mk-eyebrow">For coaches</span>
            <h1>More coaching. <em>Less everything else.</em></h1>
            <p className="mk-lead">Your best work happens in the conversation. Huvoxa Coach takes the preparing, the remembering, the writing up and the chasing off your plate, and gives you a way to show what changed.</p>
            <div className="mk-btns"><Link className="mk-btn p" href="/contact?kind=coach_access">Request access</Link><Link className="mk-btn" href="/library">Explore the library</Link></div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec">
        <div className="mk-w">
          <div className="mk-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(250px,1fr))" }}>
            {MOMENTS.map(([k, t, d], i) => <Reveal key={k} delay={i * 80}><div className="mk-card hl"><span className="n">{String(i + 1).padStart(2, "0")} · {k}</span><h3 style={{ marginTop: 6 }}>{t}</h3><p>{d}</p></div></Reveal>)}
          </div>
        </div>
      </section>

      <section className="mk-sec" style={{ background: "rgba(74,210,228,.04)", borderBlock: "1px solid var(--line)" }}>
        <div className="mk-w mk-split">
          <Reveal><span className="mk-eyebrow">Your method, your brand</span><h2>It looks like you. It works like you.</h2>
            <p className="mk-lead">Your coachees open an app with your name, your colours and your welcome. Coach the way you coach: use the four-layer method, {COACHING_MODELS.filter((m) => m.id !== COACHING_MODELS[0]!.id).map((m) => m.name).join(", ")}, or build your own model with your own stages.</p></Reveal>
          <Reveal delay={100}>
            <div className="mk-ui"><div className="mk-ui-h"><b>Your coachee&apos;s app</b><span className="pill">Your brand</span></div>
              <div className="mk-ui-r"><i>Welcome</i>Hello, and welcome to your space with your coach. This is where we keep going between sessions.</div>
              <div className="mk-ui-r hl"><i>Your model</i>Reality → Options → Experiment → Review</div>
              <div className="mk-ui-r"><i>Your logo and colour</i>Applied across the whole app</div></div>
            <span className="mk-sample" style={{ display: "block", textAlign: "center", marginTop: 8 }}>Example screen</span>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec">
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Know where each coachee is</span><h2>A co-pilot that notices.</h2></Reveal>
          <div className="mk-grid">
            <Reveal><div className="mk-card"><h3>It guides the work</h3><p>See which layer a coachee is in, what you have not yet covered and when you are asking for change before the insight is there.</p></div></Reveal>
            <Reveal delay={80}><div className="mk-card"><h3>It spots the quiet ones</h3><p>Signals tell you who has gone quiet in the app, who shared a reflection and who is ready to move on.</p></div></Reveal>
            <Reveal delay={160}><div className="mk-card"><h3>It keeps you sharp</h3><p>Share chosen extracts with your supervisor and keep your own reflective practice in one place.</p></div></Reveal>
          </div>
        </div>
      </section>

      <section className="mk-sec" style={{ background: "rgba(74,210,228,.04)", borderBlock: "1px solid var(--line)" }}>
        <div className="mk-w mk-split">
          <Reveal><span className="mk-eyebrow">The practice partner</span><h2>Give every coachee a sparring partner.</h2>
            <p className="mk-lead">You create characters with a mood and a situation. Your coachee picks one and talks it through by voice, up to five times a week, as long as you allow. You read the transcript before your next session and know exactly what they are working on.</p>
            <div className="mk-btns"><Link className="mk-btn" href="/#practice">See it talk</Link></div></Reveal>
          <Reveal delay={100}>
            <div className="mk-grid" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 0 }}>
              {[["Supportive", "warm, still honest"], ["Sceptical", "needs convincing"], ["Resistant", "pushes back"], ["Anxious", "needs reassurance"]].map(([m, d]) => <div key={m} className="mk-tile"><span className="tag">Mood</span><h3>{m}</h3><p>{d}</p></div>)}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec">
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Built for teams too</span><h2>One coach or a whole practice.</h2></Reveal>
          <div className="mk-grid">
            <Reveal><div className="mk-card"><h3>Team plans</h3><p>Add coaches, share a pool of credits and give every coach their own private space.</p></div></Reveal>
            <Reveal delay={80}><div className="mk-card"><h3>Your own storage</h3><p>Prefer your recordings in your own cloud? Connect it.</p></div></Reveal>
            <Reveal delay={160}><div className="mk-card"><h3>Pay for what you use</h3><p>Credits power the AI features. Start with a set we give you.</p></div></Reveal>
          </div>
        </div>
      </section>

      <div className="mk-w"><Reveal><div className="mk-cta-band"><h2>See it with your own coachee.</h2><p>Request access and we will set you up personally.</p><div className="mk-btns" style={{ justifyContent: "center" }}><Link className="mk-btn p" href="/contact?kind=coach_access">Request access</Link></div></div></Reveal></div>
    </MkShell>
  );
}
