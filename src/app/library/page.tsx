import Link from "next/link";
import MkShell from "@/components/mk/MkShell";
import Reveal from "@/components/mk/Reveal";
import LibraryShowcase from "@/components/mk/LibraryShowcase";
import { CATALOGUE } from "@/lib/assessments/catalogue";
import { ACTIVITIES } from "@/lib/model/activities";
import { COACHING_MODELS } from "@/lib/model/coaching-models";
import { SESSION_FLOW } from "@/lib/model/coaching-types";

export const metadata = { title: "The library", description: "Questionnaires, assessments, activities and coaching models, built in and ready to use.", robots: { index: true, follow: true } };

export default function Page() {
  const qs = CATALOGUE.filter((c) => c.kind === "questionnaire");
  const tools = CATALOGUE.filter((c) => c.kind === "assessment");
  const three = CATALOGUE.filter((c) => c.kind === "360");
  return (
    <MkShell>
      <section className="mk-hero" style={{ paddingBottom: 10 }}>
        <div className="mk-w" style={{ gridTemplateColumns: "1fr" }}>
          <Reveal><span className="mk-eyebrow">The library</span><h1>Everything you reach for, <em>already in the box.</em></h1>
            <p className="mk-lead">{qs.length} questionnaires, results from {tools.length} assessments, a 360 round, {ACTIVITIES.length} activities, {COACHING_MODELS.length} coaching models and a session flow. Open any session with the right tool in hand.</p></Reveal>
        </div>
      </section>

      <section className="mk-sec">
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Questionnaires</span><h2>Sent to their phone. Read in seconds.</h2></Reveal>
          <Reveal delay={100}><div style={{ marginTop: 22 }}><LibraryShowcase items={qs} /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ background: "rgba(74,210,228,.04)", borderBlock: "1px solid var(--line)" }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Assessments</span><h2>Bring in what you already use.</h2><p className="mk-lead">Upload the report or type the scores. They sit beside the coaching, with a chart, a reading and the questions to ask. Repeat them to show change.</p></Reveal>
          <div className="mk-grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(230px,1fr))" }}>
            {[...tools, ...three].map((t, i) => <Reveal key={t.id} delay={(i % 4) * 60}><div className="mk-tile" style={{ borderTop: `3px solid ${t.tint}` }}><span className="tag">{t.category}</span><h3>{t.name}</h3><p>{t.blurb}</p></div></Reveal>)}
          </div>
        </div>
      </section>

      <section className="mk-sec">
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Between sessions</span><h2>{ACTIVITIES.length} activities that make the thinking stick.</h2></Reveal>
          <div className="mk-grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))" }}>
            {ACTIVITIES.map((a, i) => <Reveal key={a.id} delay={(i % 4) * 60}><div className="mk-tile"><span className="tag">{a.minutes} min · {a.focus}</span><h3>{a.title}</h3><p>{a.instructions.length > 130 ? a.instructions.slice(0, 127) + "…" : a.instructions}</p></div></Reveal>)}
          </div>
        </div>
      </section>

      <section className="mk-sec" style={{ background: "rgba(74,210,228,.04)", borderBlock: "1px solid var(--line)" }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Models and flow</span><h2>Coach your way.</h2></Reveal>
          <div className="mk-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
            {COACHING_MODELS.map((m, i) => <Reveal key={m.id} delay={i * 60}><div className="mk-tile"><span className="tag">Model</span><h3>{m.name}</h3><p>{m.summary}</p></div></Reveal>)}
          </div>
          <Reveal><h3 style={{ marginTop: 40 }}>A session, step by step</h3>
            <div className="mk-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))" }}>
              {SESSION_FLOW.map((s) => <div key={s.step} className="mk-tile"><span className="tag">{s.step}</span><p>{s.detail}</p></div>)}
            </div></Reveal>
        </div>
      </section>

      <div className="mk-w"><Reveal><div className="mk-cta-band"><h2>All of it, from day one.</h2><p>Every coach gets the whole library.</p><div className="mk-btns" style={{ justifyContent: "center" }}><Link className="mk-btn p" href="/contact?kind=coach_access">Request access</Link></div></div></Reveal></div>
    </MkShell>
  );
}
