import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import MkShell from "@/components/mk/MkShell";
import HeroFace from "@/components/mk/HeroFace";
import { getAuth } from "@/lib/auth";
import { CATALOGUE } from "@/lib/assessments/catalogue";
import { COACHING_MODELS } from "@/lib/model/coaching-models";
import { VOICES } from "@/lib/rehearsal/service";

export const metadata = {
  title: "Huvoxa Coach: coaching that keeps working after the session ends",
  description: "The coaching workspace with consent built in, AI that only sees de-identified text, a private app for every coachee, and a voice practice partner for hard conversations.",
  robots: { index: true, follow: true },
};
export const dynamic = "force-dynamic";

export default async function Home() {
  // Signed-in coaches go straight to their dashboard. Everyone else sees the public page.
  const s = await getAuth().api.getSession({ headers: await headers() }).catch(() => null);
  if (s) redirect("/dashboard");
  return (
    <MkShell>
      <section className="mk-hero">
        <div className="mk-w">
          <div>
            <span className="mk-eyebrow">The coaching workspace</span>
            <h1>Coaching that doesn&apos;t stop when <em>the session ends.</em></h1>
            <p className="mk-lead">Huvoxa Coach carries the whole relationship: consent before you record, a briefing before you meet, a debrief after, a private app for your coachee in between, and a voice practice partner for the conversation they dread. The AI only ever sees text with the names taken out.</p>
            <div className="mk-btns">
              <Link className="mk-btn p" href="/contact?kind=coach_access">Request access</Link>
              <Link className="mk-btn" href="/contact?kind=find_coach">I am looking for a coach</Link>
            </div>
            <p style={{ fontSize: 14, marginTop: 14 }}>Access is by invitation while we grow carefully. Ask and we will set you up personally.</p>
          </div>
          <div className="mk-stage">
            <HeroFace />
            <div className="mk-chip"><b>Practice partner</b> · a made-up person your coachee rehearses with, out loud, within the limits you set.</div>
          </div>
        </div>
      </section>

      <div className="mk-strip">
        <div className="mk-w">
          <div><b>4 layers</b><span>Relationship, Insight, Change, Transfer, guiding you every session</span></div>
          <div><b>{CATALOGUE.length} assessments</b><span>bring in results from tools you already use</span></div>
          <div><b>{VOICES.length} voices</b><span>for the practice partner, each one you can hear first</span></div>
          <div><b>0 real names</b><span>reach the AI. Only de-identified text does</span></div>
        </div>
      </div>

      <section className="mk-sec" id="how">
        <div className="mk-w">
          <span className="mk-eyebrow">One relationship, four moments</span>
          <h2>Everything around the conversation, handled.</h2>
          <p className="mk-lead">Most tools cover one slice: scheduling, notes or an AI summary. Huvoxa Coach follows the coachee from the first consent to the practice they do alone on a Tuesday night.</p>
          <div className="mk-grid">
            <div className="mk-card"><span className="n">Before</span><h3>Walk in prepared</h3><ul><li>AI briefing from de-identified history</li><li>A plan that follows the four layers</li><li>Booking with a calendar invite for both of you</li></ul></div>
            <div className="mk-card"><span className="n">During</span><h3>Consent first, always</h3><ul><li>The coachee scans a QR code on their own phone to agree</li><li>No agreement, no recording</li><li>Transcript made, audio deleted</li></ul></div>
            <div className="mk-card"><span className="n">After</span><h3>Debrief in minutes</h3><ul><li>AI debrief draft that you edit and approve</li><li>A recap for the coachee in your voice, only after you approve it</li><li>Experiments and commitments set before they leave</li></ul></div>
            <div className="mk-card hl"><span className="n">Between</span><h3>Their own coaching app</h3><ul><li>Goals, reflections, notes, messages and reminders</li><li>Installs on their phone, signs in with Face ID or fingerprint</li><li>Practice conversations, when you switch them on</li></ul></div>
          </div>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <span className="mk-eyebrow">A method, not just a tool</span>
          <h2>The app knows where your coachee is, and tells you.</h2>
          <p className="mk-lead">Coaching tends to stall at the same places. Huvoxa Coach is built on four layers and nudges you when a coachee is ready to move on, or when you are asking for change before the insight is there.</p>
          <div className="mk-layers">
            <div><span className="n mk-eyebrow">1</span><h3>Relationship</h3><p>Trust and agreement on what this is for.</p></div>
            <div><span className="n mk-eyebrow">2</span><h3>Insight</h3><p>Seeing the pattern, with assessments and feedback as evidence.</p></div>
            <div><span className="n mk-eyebrow">3</span><h3>Change</h3><p>Small experiments and commitments between sessions.</p></div>
            <div><span className="n mk-eyebrow">4</span><h3>Transfer</h3><p>Making it stick at work, and proving it with progress.</p></div>
          </div>
          <p style={{ fontSize: 15, marginTop: 14 }}>Prefer another model? There are {COACHING_MODELS.length} built in, including GROW, OSKAR, CLEAR and FUEL, and you can build your own.</p>
        </div>
      </section>

      <section className="mk-sec" id="practice" style={{ background: "rgba(74,210,228,.04)", borderBlock: "1px solid var(--line)" }}>
        <div className="mk-w mk-split">
          <div className="mk-phone" aria-hidden="true">
            <div className="scr">
              <div style={{ textAlign: "center", color: "#9fb0c2", fontSize: 13 }}>Practice · 7 of 10 minutes</div>
              <div style={{ aspectRatio: "1/1", borderRadius: 20, background: "radial-gradient(circle at 50% 45%, rgba(74,210,228,.35), rgba(6,9,19,0) 65%)", display: "grid", placeItems: "center", color: "#4ad2e4", fontSize: 44 }}>● ● ●</div>
              <div className="row-i"><b>Sam · sceptical</b>&ldquo;Why should I believe this plan is different?&rdquo;</div>
              <div className="row-i"><span className="pill">You are speaking</span></div>
            </div>
          </div>
          <div>
            <span className="mk-eyebrow">Practice partner</span>
            <h2>Rehearse the hard conversation before it happens.</h2>
            <p className="mk-lead">You set up a made-up character and a situation: a team lead told their project is being cut, a manager who needs to give difficult feedback. Your coachee talks to it out loud, on their phone, whenever it suits them, as often as you allow.</p>
            <div className="mk-grid" style={{ marginTop: 18 }}>
              <div className="mk-card"><h3>You stay in charge</h3><p>You choose the characters, the mood, up to 5 practices a week and up to 15 minutes each. You see the cost in credits before you save.</p></div>
              <div className="mk-card"><h3>Transcript for your next session</h3><p>The conversation is saved as text for you and the coachee. No audio is kept. It is deleted after 12 months, or sooner if either of you deletes it.</p></div>
            </div>
            <p style={{ fontSize: 14.5 }}>Honest note: voice practice runs through OpenAI, outside the UAE, so the coachee gives a separate agreement first and uses made-up names.</p>
          </div>
        </div>
      </section>

      <section className="mk-sec">
        <div className="mk-w">
          <span className="mk-eyebrow">Evidence, not just opinion</span>
          <h2>Show the change, and who agreed to show it.</h2>
          <div className="mk-grid">
            <div className="mk-card"><h3>{CATALOGUE.length} assessments</h3><p>Import results from the instruments you already use and see them next to the coaching. Your own notes on repeat rounds show before and after.</p></div>
            <div className="mk-card"><h3>360 feedback</h3><p>Send an observer round, with line manager, peers and direct reports, and read it alongside the coachee&apos;s own view.</p></div>
            <div className="mk-card"><h3>Progress you can see</h3><p>Goal ratings, commitments kept, experiments done and charts that show movement across sessions.</p></div>
            <div className="mk-card"><h3>Sponsor reports the coachee controls</h3><p>The person paying for coaching can get a progress report. The coachee reads each section first and approves or declines it. The sponsor sees only what was approved.</p></div>
          </div>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <span className="mk-eyebrow">Trust you can check</span>
          <h2>Built for the things coaches have to protect.</h2>
          <div className="mk-grid">
            <div className="mk-card"><h3>Names never reach the AI</h3><p>A private list of real names is swapped for labels before any AI sees a word. If anything slips through, the run stops.</p></div>
            <div className="mk-card"><h3>Your coachees are yours</h3><p>Sensitive text is encrypted. Other coaches cannot see it. Administrators and team owners see counts only, never coachee content.</p></div>
            <div className="mk-card"><h3>Consent on the record</h3><p>Every agreement, every recording and every share is logged in an audit trail that cannot be edited.</p></div>
            <div className="mk-card"><h3>Recordings do not linger</h3><p>Audio is deleted once the transcript exists, with a 24-hour safety sweep behind it.</p></div>
          </div>
        </div>
      </section>

      <section className="mk-sec" id="compare" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <span className="mk-eyebrow">How we compare</span>
          <h2>Where we fit among the tools you have probably looked at.</h2>
          <p className="mk-lead">We studied the leaders before building. Each is good at something real. Here is the honest picture, taken from their own websites.</p>
          <div className="mk-vs">
            <div className="mk-card"><div className="lead-in">Practice-management tools · CoachAccountable</div><h3>Great admin, little coaching intelligence</h3><p>They give you a branded client portal, action plans, worksheets, session notes, reminders, group coaching and a Zapier link. They do not guide the coaching or draft anything from the session.</p><p><b style={{ color: "var(--ink)" }}>Huvoxa adds:</b> consent by QR, an AI briefing and debrief on de-identified text, the four-layer guidance, assessments and a coachee voice practice partner.</p><div className="lead">Where they lead: invoicing and payments, group programmes, integrations. We have none of these yet.</div></div>
            <div className="mk-card"><div className="lead-in">Enterprise platforms · CoachHub, BetterUp</div><h3>Huge coach networks, built for HR buyers</h3><p>They offer thousands of coaches in dozens of countries, an AI coach with video role-play, and reporting to the company. Their customer is the organisation.</p><p><b style={{ color: "var(--ink)" }}>Huvoxa adds:</b> a workspace for the coach you already work with, so your method, your branding and your coachee relationship stay yours. The coachee approves what a sponsor sees.</p><div className="lead">Where they lead: size of coach network, languages, enterprise certifications. We are a young product.</div></div>
            <div className="mk-card"><div className="lead-in">AI note-takers · Otter, Fathom and similar</div><h3>Good transcripts, no coaching structure</h3><p>They record and summarise any meeting. They do not ask for the coachee&apos;s agreement the coaching way, or know what a coaching conversation is for.</p><p><b style={{ color: "var(--ink)" }}>Huvoxa adds:</b> consent before recording, de-identification, a plan, experiments, and the coachee&apos;s own space between sessions.</p><div className="lead">Where they lead: meetings of every kind, in any tool. We are only for coaching.</div></div>
          </div>
        </div>
      </section>

      <section className="mk-sec" style={{ paddingTop: 0 }}>
        <div className="mk-w">
          <div className="mk-card" style={{ padding: 28 }}>
            <span className="mk-eyebrow">What it is not, yet</span>
            <p style={{ marginBottom: 0 }}>No billing or invoicing. No group programmes. No automatic coach matching: if you ask us for a coach, a person replies with options. No Arabic or other languages in the app screens yet. We would rather say so now than have you find out later.</p>
          </div>
        </div>
      </section>

      <div className="mk-w">
        <div className="mk-cta-band">
          <h2>Two ways in</h2>
          <p>Coaches: ask for access and we will set you up with starting credits and a first coachee in a short call. Looking for a coach: tell us what you want to work on and whether you prefer online or in person.</p>
          <div className="mk-btns" style={{ justifyContent: "center" }}>
            <Link className="mk-btn p" href="/contact?kind=coach_access">Request access</Link>
            <Link className="mk-btn" href="/contact?kind=find_coach">Find me a coach</Link>
          </div>
        </div>
      </div>
    </MkShell>
  );
}
