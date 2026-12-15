import Link from "next/link";
import MkShell from "@/components/mk/MkShell";
import Reveal from "@/components/mk/Reveal";
import Journey from "@/components/mk/Journey";
import HeroFace from "@/components/mk/HeroFace";
import ChatDemo from "@/components/mk/ChatDemo";

export const metadata = { title: "For coaches", description: "Prepare in minutes, be present in the room, keep coachees moving between sessions, and prove the change.", robots: { index: true, follow: true } };

export default function Page() {
  return (
    <MkShell>
      <section className="mk-hero">
        <div className="mk-w" style={{ gridTemplateColumns: "1fr" }}>
          <Reveal>
            <span className="mk-eyebrow">For coaches</span>
            <h1>Do the coaching. <em>We do the rest.</em></h1>
            <p className="mk-lead">The evening of prep, the note-taking, the follow-up emails, the chasing, the report for the sponsor. Gone. What is left is the part only you can do.</p>
            <div className="mk-btns"><Link className="mk-btn p" href="/demo">Try the demo</Link><Link className="mk-btn" href="/contact?kind=coach_access">Ask for access</Link></div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><div className="isl"><Journey /></div></Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><h2 style={{ maxWidth: "15ch" }}>What changes for you.</h2></Reveal>
          <Reveal delay={80}>
            <div style={{ marginTop: 30 }}>
              <div className="mx-row"><span className="n">1</span><h3>You walk in prepared, in minutes.</h3><p>A briefing on what happened since last time, which commitments were kept and where the work sits. <b>No more reading old notes in the lift.</b></p></div>
              <div className="mx-row"><span className="n">2</span><h3>You are fully present.</h3><p>Your coachee agrees on their own phone, you tag the moments that matter, and the transcript is waiting afterwards. <b>Your eyes stay on them, not your notebook.</b></p></div>
              <div className="mx-row"><span className="n">3</span><h3>Follow-up writes itself.</h3><p>A first-draft debrief and a recap for your coachee, ready to edit. Nothing is sent until you approve it. <b>Ten minutes becomes two.</b></p></div>
              <div className="mx-row"><span className="n">4</span><h3>Coachees do the work between sessions.</h3><p>Experiments, reflections, reminders and messages in their own app, plus an AI coach to practise on. <b>Sessions start further along.</b></p></div>
              <div className="mx-row"><span className="n">5</span><h3>Every assessment becomes a conversation.</h3><p>Pictures, combinations, what can move and what it changes at work, with a session script and a commitment at the end. <b>Present it with one tap.</b> <Link href="/results" style={{ color: "var(--accent)", fontWeight: 600 }}>See how →</Link></p></div>
              <div className="mx-row"><span className="n">6</span><h3>You can prove it worked.</h3><p>Confidence over time, before-and-after results and sponsor reports your coachee approves. <b>Renewals get easier.</b></p></div>
              <div className="mx-row"><span className="n">7</span><h3>You hear what others notice.</h3><p>Every six weeks you are reminded to ask the manager and the team what has changed. Their words sit next to the numbers. <b>That is the proof a sponsor trusts.</b></p></div>
              <div className="mx-row"><span className="n">8</span><h3>You see your whole practice.</h3><p>Sessions held, experiments kept and confidence movement across every coachee, and what your coachees say about your sessions, anonymously. <b>You know what your coaching does.</b></p></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal>
            <div className="isl">
              <div className="mx-split">
                <div>
                  <span className="mk-eyebrow">Your AI practice coach</span>
                  <h2>Your coachee practises. You see how it went.</h2>
                  <p className="mk-lead">Design the character, set the mood and choose the voice. Decide how often and how long your coachee can practise. They talk it through out loud and get practical feedback at the end. You read the transcript before the next session.</p>
                </div>
                <div><div className="mk-stage" style={{ aspectRatio: "16 / 10", boxShadow: "none", marginBottom: 14 }}><HeroFace /></div><ChatDemo /></div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" id="research" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><span className="mk-eyebrow">Built on the research</span><h2 style={{ maxWidth: "18ch" }}>Where coaching is going. And where this already is.</h2><p className="mk-lead">We read what the global coaching studies and the trials of AI in coaching say works. Then we built around it.</p></Reveal>
          <Reveal delay={80}>
            <div style={{ marginTop: 30 }}>
              <div className="mx-row"><span className="n">1</span><h3>Change happens between sessions.</h3><p>Research on the coaching relationship finds it matters most early on, which is why the work in between counts. <a href="https://radar.brookes.ac.uk/radar/items/830b5e4a-e3ad-4e27-92d0-1d80ccba82b9/1" target="_blank" rel="noreferrer">Working-alliance study</a>. <b>Every coachee has an experiment, reminders and a coach in their pocket all week.</b></p></div>
              <div className="mx-row"><span className="n">2</span><h3>Specific plans beat good intentions.</h3><p>A 2026 study of coaching found that concrete, actionable plans are what carry the change. <a href="https://www.apa.org/pubs/highlights/spotlight/coaching-actionable-planning.html" target="_blank" rel="noreferrer">APA summary</a>. <b>Every experiment is an &ldquo;if this happens, I will do that&rdquo;, and it comes back at the check-in.</b></p></div>
              <div className="mx-row"><span className="n">3</span><h3>AI is strongest at rehearsal, reflection and follow-through.</h3><p>Trials of AI in coaching point the same way: let it rehearse, reflect and hold people to their commitments, with the human coach leading. <a href="https://peoplemanagingpeople.com/performance-management/ai-coaching-results/" target="_blank" rel="noreferrer">2026 trial</a>. <b>Sam rehearses the hard conversation. You stay the coach.</b></p></div>
              <div className="mx-row"><span className="n">4</span><h3>Sponsors want proof, and most clients have one.</h3><p>Roughly six in ten coaching clients are paid for by their employer. <a href="https://coachingfederation.org/blog/coaching-as-a-strategic-advantage-what-the-2025-global-coaching-study-reveals/" target="_blank" rel="noreferrer">ICF 2025 global study</a>. <b>Confidence over time, before-and-after results and what others notice, in one page the sponsor can read.</b></p></div>
              <div className="mx-row"><span className="n">5</span><h3>Coaches want better tools, and few have them.</h3><p>More than half of coaches call better platforms a priority, yet fewer than one in five invested in new technology last year. <a href="https://tandemcoach.co/trends-in-executive-coaching/" target="_blank" rel="noreferrer">ICF 2025 data</a>. <b>Preparation, notes, follow-up and proof in one workspace.</b></p></div>
              <div className="mx-row"><span className="n">6</span><h3>Standards for AI in coaching are arriving.</h3><p>The ICF now publishes AI coaching standards on ethics, consent and bias. <a href="https://coachingfederation.org/resource/icf-artificial-intelligence-ai-coaching-framework-and-standards" target="_blank" rel="noreferrer">ICF AI standards</a>. <b>Nothing is recorded without your coachee agreeing first, on their own phone.</b></p></div>
              <div className="mx-row"><span className="n">7</span><h3>The region is growing fastest.</h3><p>Coaches in the Middle East and Africa are the most optimistic of any region about growth. <a href="https://coachingfederation.org/blog/coaching-as-a-strategic-advantage-what-the-2025-global-coaching-study-reveals/" target="_blank" rel="noreferrer">ICF 2025 global study</a>. <b>Built and run from the UAE, for coaches here and beyond.</b></p></div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <Reveal><h2 style={{ maxWidth: "16ch" }}>Run it like your own practice.</h2></Reveal>
          <Reveal delay={80}>
            <div style={{ marginTop: 30 }}>
              <div className="mx-row"><span className="n">◐</span><h3>Your brand</h3><p>Your name, logo, colours and welcome message on the coachee app.</p></div>
              <div className="mx-row"><span className="n">◷</span><h3>Booking</h3><p>Coachees book sessions and get a calendar file straight away.</p></div>
              <div className="mx-row"><span className="n">◎</span><h3>Teams</h3><p>Invite colleagues, share a credit pool and keep every coachee private to their own coach.</p></div>
              <div className="mx-row"><span className="n">▤</span><h3>A library</h3><p>Questionnaires, assessments, activities and coaching models, or build your own. <Link href="/library" style={{ color: "var(--accent)", fontWeight: 600 }}>Open the library →</Link></p></div>
            </div>
          </Reveal>
        </div>
      </section>

      <div className="mk-w" style={{ paddingBottom: 80 }}>
        <Reveal><div className="mx-cta"><h2>Ready when you are.</h2><p>Open the demo in one tap, then ask for access and we will set you up personally.</p><div className="mk-btns" style={{ justifyContent: "center" }}><Link className="mk-btn p" href="/demo">Try the demo</Link><Link className="mk-btn" href="/contact?kind=coach_access">Ask for access</Link></div></div></Reveal>
      </div>
    </MkShell>
  );
}
