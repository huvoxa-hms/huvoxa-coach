import Link from "next/link";
import MkShell from "@/components/mk/MkShell";
import Reveal from "@/components/mk/Reveal";
import { RingCards, sampleItems, ComboMap, MoveCards, ImpactTiles, ModelRail, CommitCard, PresentScreen, COUNTS } from "@/components/mk/ResultsShow";
import { CATALOGUE } from "@/lib/assessments/catalogue";
import { COMBOS } from "@/lib/assessments/combos";

export const metadata = {
  title: "Results that become conversations",
  description: "Every assessment, scale by scale, turned into a conversation your coachee can follow: combinations, what can move, what it changes at work, and a commitment that sticks.",
  robots: { index: true, follow: true },
};

export default function Page() {
  const n = COUNTS();
  const tools = CATALOGUE.filter((c) => c.kind === "assessment");
  const items = sampleItems();
  return (
    <MkShell>
      <section className="mk-hero">
        <div className="mk-w">
          <div>
            <span className="mk-eyebrow">Results walkthrough</span>
            <h1>A score is a number. <em>A conversation is the change.</em></h1>
            <p className="mk-lead">Bring in any of {n.assessments} assessments. Huvoxa Coach turns every scale into a picture your coachee understands, a plain read on what it does at work, and a commitment they can keep.</p>
            <div className="mk-btns"><Link className="mk-btn p" href="/contact?kind=coach_access">Contact us</Link><Link className="mk-btn" href="#combine">See combinations</Link></div>
          </div>
          <div className="isl rz-hero"><RingCards items={items} big /></div>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal>
            <div className="mx-nums">
              <div><div className="v">{n.assessments}</div><span>assessments, mapped</span></div>
              <div><div className="v">{n.scales}</div><span>scales and subscales explained</span></div>
              <div><div className="v">{COMBOS.length}</div><span>expert combinations</span></div>
              <div><div className="v">1 tap</div><span>to present to your coachee</span></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">See the whole picture</span><h2 style={{ maxWidth: "16ch" }}>Every scale, at a glance.</h2><p className="mk-lead">Strengths, watch-outs and gaps in colour. Scales and the subscales that drive them, kept apart, so nothing is over-read.</p></Reveal>
          <Reveal delay={80}><div className="isl" style={{ marginTop: 34 }}><RingCards items={items} big /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" id="combine" style={{ paddingTop: 0 }}>
        <div className="mk-w mx-split">
          <Reveal>
            <span className="mk-eyebrow">Combination explainer</span>
            <h2>Drop two scales in. See what they do together.</h2>
            <p className="mk-lead">Confident and distrustful is a different story from confident alone. Drag any scales from any assessment into the box and the app shows how they reinforce, offset or collide, where it lands at work, and what to ask.</p>
            <ul className="mk-ticks"><li>Up to five scales, across assessments</li><li>Work-life bars show each scale as a dot</li><li>Coach notes and a question for the room</li></ul>
          </Reveal>
          <Reveal delay={120}><div className="isl"><ComboMap /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Honest about change</span><h2 style={{ maxWidth: "18ch" }}>What can move, and what never will.</h2><p className="mk-lead">A preference is not a skill. Every scale is labelled, so you coach the right thing and never promise a coachee a new personality.</p></Reveal>
          <Reveal delay={80}><div className="isl" style={{ marginTop: 34 }}><MoveCards /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w mx-split">
          <Reveal delay={80}><div className="isl"><ImpactTiles /></div></Reveal>
          <Reveal>
            <span className="mk-eyebrow">Impact</span>
            <h2>If it moves, what changes?</h2>
            <p className="mk-lead">Slide the aim and watch relationships, team trust, results and composure respond. Switch to “under pressure” to see how the same scale behaves on a bad day. Examples are written for the coachee&apos;s own job level.</p>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Run the conversation</span><h2 style={{ maxWidth: "18ch" }}>Your coaching model, built into every page.</h2><p className="mk-lead">Relationship, insight, change, transfer. Each result comes with a ready session script: what to ask, what to listen for, what to leave with, and how many minutes it deserves.</p></Reveal>
          <Reveal delay={80}><div className="isl" style={{ marginTop: 34 }}><ModelRail /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w mx-split">
          <Reveal>
            <span className="mk-eyebrow">Present mode</span>
            <h2>One tap. The room is theirs.</h2>
            <p className="mk-lead">Turn the screen towards your coachee. Present mode hides your notes, scripts and prompts and leaves the clean picture, the combinations and the commitment. On an iPad, on a laptop or on their own phone.</p>
            <div className="mk-btns"><Link className="mk-btn p" href="/contact?kind=coach_access">Contact us</Link></div>
          </Reveal>
          <Reveal delay={120}><div className="isl" style={{ display: "grid", placeItems: "center" }}><PresentScreen /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w mx-split">
          <Reveal delay={80}><div className="isl"><CommitCard /></div></Reveal>
          <Reveal>
            <span className="mk-eyebrow">It sticks</span>
            <h2>Every result ends in one small, specific commitment.</h2>
            <p className="mk-lead">A moment, a new behaviour, signs it is working and an if-then plan. It is saved against the coachee, comes back at the check-in date, and you tick it off when it is done.</p>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><h2 style={{ maxWidth: "18ch" }}>The assessments it understands.</h2></Reveal>
          <Reveal><ul className="mx-list">{tools.map((t) => <li key={t.id}>{t.name}<small>{t.category}</small></li>)}</ul></Reveal>
        </div>
      </section>

      <div className="mk-w" style={{ paddingBottom: 80 }}>
        <Reveal><div className="mx-cta"><h2>Turn the next report into a breakthrough.</h2><p>Ask for access. We set you up personally, with credits to try everything.</p><div className="mk-btns" style={{ justifyContent: "center" }}><Link className="mk-btn p" href="/contact?kind=coach_access">Contact us</Link></div></div></Reveal>
      </div>
    </MkShell>
  );
}
