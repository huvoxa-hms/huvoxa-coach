import Link from "next/link";
import MkShell from "@/components/mk/MkShell";
import { KINDS, MODES, TOPICS } from "@/lib/contact/service";
import { submitContactAction } from "@/app/actions/contact";

export const metadata = { title: "Contact", description: "Ask for access as a coach, or tell us what you need and we will find you a coach.", robots: { index: true, follow: true } };

export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string; error?: string; sent?: string }> }) {
  const { kind: k, error, sent } = await searchParams;
  const kind = KINDS.some(([x]) => x === k) ? k! : "find_coach";
  const find = kind === "find_coach", coach = kind === "coach_access";
  return (
    <MkShell>
      <section className="mk-sec" style={{ paddingTop: 48 }}>
        <div className="mk-w" style={{ maxWidth: 760 }}>
          {sent ? (
            <div className="mk-card hl" style={{ padding: 32 }}>
              <h1 style={{ fontSize: 36 }}>Thank you.</h1>
              <p className="mk-lead">We have your message and a person will reply by email, usually within two working days.</p>
              <div className="mk-btns"><Link className="mk-btn" href="/">Back to the home page</Link></div>
            </div>
          ) : (
            <>
              <span className="mk-eyebrow">Contact</span>
              <h1 style={{ fontSize: "clamp(32px,4.4vw,48px)" }}>{find ? "Tell us what you need, we will find you a coach." : coach ? "Ask for access." : "Say hello."}</h1>
              <p className="mk-lead">{find ? "We reply personally with coach options that fit your goal, place and language. We do not share your details with any coach until you say yes." : coach ? "Access is by invitation while we grow carefully. Tell us about your practice and we will set you up personally." : "A question, an idea or a problem. We read every message."}</p>
              <div className="mk-kinds" role="tablist">
                {KINDS.map(([v, t]) => <Link key={v} href={`/contact?kind=${v}`} className={v === kind ? "on" : ""} aria-current={v === kind ? "page" : undefined}>{t}</Link>)}
              </div>
              {error ? <div className="mk-err" role="alert">{error}</div> : null}
              <form action={submitContactAction} className="mk-form">
                <input type="hidden" name="kind" value={kind} />
                <div className="hp" aria-hidden="true"><label>Leave this empty<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label></div>
                <div className="two">
                  <label>Your name<input name="name" type="text" required maxLength={120} autoComplete="name" /></label>
                  <label>Email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
                </div>
                <div className="two">
                  <label>Phone or WhatsApp (optional)<input name="phone" type="tel" maxLength={40} autoComplete="tel" /></label>
                  <label>Language you prefer to be coached in{find ? "" : " (optional)"}<input name="language" type="text" maxLength={60} placeholder="e.g. English, Arabic" /></label>
                </div>
                {find ? (
                  <>
                    <div className="two">
                      <label>Country<input name="country" type="text" required maxLength={80} autoComplete="country-name" placeholder="e.g. United Arab Emirates" /></label>
                      <label>City<input name="city" type="text" maxLength={80} autoComplete="address-level2" placeholder="e.g. Dubai" /></label>
                    </div>
                    <label>How would you like to meet?
                      <select name="mode" required defaultValue="online">{MODES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                    </label>
                    <label>What would you like help with?
                      <select name="topic" defaultValue={TOPICS[0]}>{TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}</select>
                    </label>
                    <label>Anything else we should know (optional)<textarea name="message" rows={4} maxLength={2000} placeholder="Your goal, your timing, or the kind of coach you would click with. Please keep names of other people out of it." /></label>
                  </>
                ) : (
                  <>
                    {coach ? <div className="two">
                      <label>Your practice or company (optional)<input name="org" type="text" maxLength={120} /></label>
                      <label>Country<input name="country" type="text" maxLength={80} autoComplete="country-name" /></label>
                    </div> : null}
                    <label>Your message<textarea name="message" rows={5} maxLength={2000} required placeholder={coach ? "How many coachees do you work with, and what would you like Huvoxa Coach to take off your hands?" : "How can we help?"} /></label>
                  </>
                )}
                <label className="chk"><input name="agreed" type="checkbox" required /> <span>I agree that Huvoxa may store these details and use them to reply to me{find ? ", and to look for a coach for me" : ""}. We keep them encrypted, never sell them, and delete them if you ask.</span></label>
                <div className="mk-btns"><button className="mk-btn p" type="submit">{find ? "Find me a coach" : coach ? "Request access" : "Send"}</button></div>
              </form>
            </>
          )}
        </div>
      </section>
    </MkShell>
  );
}
