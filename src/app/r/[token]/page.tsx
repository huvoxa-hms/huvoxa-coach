import { getDb } from "@/lib/db";
import { openRater } from "@/lib/hds360/service";
import { DERAILERS, FREQUENCY } from "@/lib/hds360/items";
import { submitRaterAction } from "@/app/actions/phase2";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feedback request", robots: { index: false, follow: false } };

/** A rater's page. Items are shuffled by scale in a fixed order so no scale name is shown. */
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; done?: string }> }) {
  const { token } = await params;
  const { error, done } = await searchParams;
  if (done) return <main className="wrap" style={{ maxWidth: 560 }}><h1>Thank you</h1><p className="lead">Your answers have been saved. You can close this page.</p></main>;
  const o = await openRater(getDb(), token);
  if (!o) return <main className="wrap" style={{ maxWidth: 560 }}><h1>This link is not available</h1><p className="lead">It may already be completed or the round may be closed. Ask the person who invited you.</p></main>;
  // Interleave items from different scales so related statements are not next to each other, and no heading names a scale.
  const items = Array.from({ length: 5 }, (_, n) => DERAILERS.map((d) => ({ key: `${d.scale}.${n}`, text: d.items[n]! }))).flat();
  return (
    <main className="wrap" style={{ maxWidth: 680 }}>
      <p className="note">Leadership feedback</p>
      <h1>Your view on a leader</h1>
      <p className="lead">You were asked to give honest, confidential feedback. About 10 minutes. Your answers are combined with others in your group and never shown on their own. For each statement, choose how often you see this behaviour.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      <form action={submitRaterAction.bind(null, token)}>
        {items.map((it, i) => (
          <fieldset key={it.key} className="card" style={{ marginBottom: 10 }}>
            <legend style={{ fontSize: 15, padding: "0 4px" }}>{i + 1}. {it.text}</legend>
            <div className="row" style={{ gap: 8 }}>
              {FREQUENCY.map((l, k) => <label key={l} style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 13 }}><input type="radio" name={`i_${it.key}`} value={k + 1} required /> {l}</label>)}
            </div>
          </fieldset>
        ))}
        <button className="btn">Submit</button>
      </form>
    </main>
  );
}
