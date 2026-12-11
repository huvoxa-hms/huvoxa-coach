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
  const tools = [...CATALOGUE.filter((c) => c.kind === "assessment"), ...CATALOGUE.filter((c) => c.kind === "360")];
  return (
    <MkShell>
      <section className="mk-hero">
        <div className="mk-w" style={{ gridTemplateColumns: "1fr" }}>
          <Reveal><span className="mk-eyebrow">The library</span><h1>Everything you reach for, <em>already in the box.</em></h1>
            <p className="mk-lead">Open any session with the right tool in hand. Every coach gets all of it.</p></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><h2>{qs.length} questionnaires. Read in seconds.</h2></Reveal>
          <Reveal delay={80}><div className="isl" style={{ marginTop: 30 }}><LibraryShowcase items={qs} /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><h2 style={{ maxWidth: "16ch" }}>Bring in {tools.length} assessments you already use.</h2><p className="mk-lead">Upload the report or type the scores. Every scale and subscale is explained, combined and turned into a conversation. Repeat them to show change. <Link href="/results" style={{ color: "var(--accent)", fontWeight: 600 }}>See the walkthrough →</Link></p></Reveal>
          <Reveal><ul className="mx-list">{tools.map((t) => <li key={t.id}>{t.name}<small>{t.category}</small></li>)}</ul></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><h2 style={{ maxWidth: "16ch" }}>{ACTIVITIES.length} activities for between sessions.</h2></Reveal>
          <Reveal><ul className="mx-list">{ACTIVITIES.map((a) => <li key={a.id}>{a.title}<small>{a.minutes} min · {a.focus}</small></li>)}</ul></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><h2 style={{ maxWidth: "14ch" }}>Coach your way.</h2></Reveal>
          <Reveal delay={80}>
            <div style={{ marginTop: 26 }}>
              {COACHING_MODELS.map((m, i) => <div key={m.id} className="mx-row"><span className="n">{i + 1}</span><h3>{m.name}</h3><p>{m.summary}</p></div>)}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal>
            <div className="isl">
              <h2>A session, step by step.</h2>
              <div style={{ marginTop: 20 }}>
                {SESSION_FLOW.map((s, i) => <div key={s.step} className="mx-row"><span className="n">{i + 1}</span><h3>{s.step}</h3><p>{s.detail}</p></div>)}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <div className="mk-w" style={{ paddingBottom: 80 }}>
        <Reveal><div className="mx-cta"><h2>All of it, from day one.</h2><div className="mk-btns" style={{ justifyContent: "center", marginTop: 22 }}><Link className="mk-btn p" href="/contact?kind=coach_access">Contact us</Link></div></div></Reveal>
      </div>
    </MkShell>
  );
}
