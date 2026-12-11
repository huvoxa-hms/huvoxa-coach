import Link from "next/link";
import { and, eq, isNull } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees } from "@/lib/db/schema";
import { KINDS, listForCoach } from "@/lib/resources/service";
import { currentBook } from "@/lib/phase2/letters";
import { setBookAction } from "@/app/actions/phase2";
import { addResourceAction, archiveResourceAction, decideSuggestionAction, findResourcesAction, shareResourceAction } from "@/app/actions/watch";

export const metadata = { title: "Resources" };
export const dynamic = "force-dynamic";

const KIND_LABEL: Record<string, string> = { video: "Video", article: "Article", podcast: "Podcast", tool: "Tool", other: "Link" };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; tab?: string; found?: string; done?: string }> }) {
  const { error, tab = "library", found, done } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const cs = (await db.select().from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt)))).filter((c) => c.status !== "example");
  const label = new Map(cs.map((c) => [c.id, c.label]));
  const book = await currentBook(db, actor.userId);
  const all = await listForCoach(db, actor.userId);
  const suggested = all.flatMap((r) => r.audienceRows.filter((a) => a.state === "suggested").map((a) => ({ r, a })));
  const library = all.filter((r) => r.audience !== "suggested" || r.audienceRows.some((a) => a.state === "shared"));
  const T = (k: string, t: string, n?: number) => <Link href={`/resources?tab=${k}`} className={`tab${tab === k ? " on" : ""}`}>{t}{n ? <span className="dot">{n}</span> : null}</Link>;
  const who = (r: (typeof all)[number]) => r.audience === "all" ? "Everyone" : (() => { const n = r.audienceRows.filter((a) => a.state === "shared").map((a) => label.get(a.coacheeId) ?? "Coachee"); return n.length ? n.join(", ") : "Not shared yet"; })();
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Resource center</span><h1>Resources for your coachees</h1>
        <p className="lead">Save links you trust and share them with everyone or with chosen coachees. The app also searches for TED and TEDx talks, articles and videos that match each coachee's growth areas, and shows you who each one was found for. Nothing reaches a coachee until you approve it.</p></div>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      <div className="panel"><h2>Book of the month</h2>
        <p className="note">Your coachees see this book, with its cover, at the top of their Library.{book ? <> Now showing: <b>{book.title}</b> by {book.author}.</> : null}</p>
        <form action={setBookAction}>
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            <label className="f">Title<input name="title" required defaultValue={book?.title} /></label>
            <label className="f">Author<input name="author" required defaultValue={book?.author} /></label>
            <label className="f">ISBN (for the cover)<input name="isbn" defaultValue={book?.isbn ?? ""} placeholder="9781234567890" /></label>
          </div>
          <label className="f">Why you recommend it<textarea name="why" rows={2} defaultValue={book?.why ?? ""} /></label>
          <div className="row" style={{ marginTop: 6 }}><button className="btn">Set as book of the month</button></div>
        </form>
      </div>
      {found !== undefined ? <div className="alert" role="status" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>{Number(found) ? `${found} new suggestion${found === "1" ? "" : "s"} found.` : "No new suggestions this time."}</div> : null}
      {done ? <div className="alert" role="status" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Done.</div> : null}
      <div className="tabs" role="tablist">{T("library", "Your library")}{T("suggested", "Found for your coachees", suggested.length)}{T("add", "Add a resource")}</div>

      {tab === "add" ? (
        <div className="panel"><h2>Add a resource</h2>
          <form action={addResourceAction}>
            <input type="hidden" name="back" value="/resources" />
            <label className="f" htmlFor="title">Title</label><input id="title" name="title" type="text" required maxLength={160} />
            <label className="f" htmlFor="url">Link</label><input id="url" name="url" type="url" required placeholder="https://" />
            <div className="grid">
              <div><label className="f" htmlFor="kind">Type</label><select id="kind" name="kind">{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></div>
              <div><label className="f" htmlFor="topic">Growth area (optional)</label><input id="topic" name="topic" type="text" maxLength={80} placeholder="e.g. delegating" /></div>
            </div>
            <label className="f" htmlFor="note">Why it is worth their time (optional)</label><textarea id="note" name="note" maxLength={500} />
            <label className="f" htmlFor="audience">Share with</label>
            <select id="audience" name="audience"><option value="draft">Nobody yet (save only)</option><option value="all">All my coachees</option><option value="selected">Selected coachees (tick below)</option></select>
            {cs.length ? <fieldset style={{ border: 0, padding: 0, margin: "10px 0" }}><legend className="note">Selected coachees</legend>{cs.map((c) => <label key={c.id} style={{ display: "inline-flex", gap: 6, marginInlineEnd: 14 }}><input type="checkbox" name="c" value={c.id} /> {c.label}</label>)}</fieldset> : null}
            <button className="btn">Save</button>
          </form>
        </div>
      ) : tab === "suggested" ? (
        <>
          <div className="panel">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <div><h2>Found by the app</h2><p className="note" style={{ margin: 0 }}>Searched from each coachee's goal and development themes. Only pages the search really returned are kept. Costs a few credits per coachee.</p></div>
              <form action={findResourcesAction.bind(null, "")}><input type="hidden" name="back" value="/resources?tab=suggested" /><button className="btn">Search for all my coachees</button></form>
            </div>
            {cs.length ? <div className="row" style={{ marginTop: 10 }}>{cs.map((c) => <form key={c.id} action={findResourcesAction.bind(null, c.id)}><input type="hidden" name="back" value="/resources?tab=suggested" /><button className="btn ghost">Only {c.label}</button></form>)}</div> : null}
          </div>
          {suggested.length === 0 ? <div className="panel"><p style={{ margin: 0 }}>No suggestions waiting. Run a search above, or turn on the weekly review under <Link href="/insights">Insights</Link>.</p></div> : (
            <div className="grid">{suggested.map(({ r, a }) => (
              <div key={a.id} className="card">
                <span className="pill">{KIND_LABEL[r.kind] ?? "Link"}</span> <span className="note">{r.source}</span>
                <h3 style={{ margin: "8px 0 4px" }}><a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></h3>
                <p className="note" style={{ margin: "0 0 8px" }}>{a.reason ?? r.note}</p>
                <p style={{ margin: "0 0 10px", fontSize: 14 }}><b>Found for:</b> {label.get(a.coacheeId) ?? "Coachee"}{r.topic ? <> · <span className="note">{r.topic}</span></> : null}</p>
                <div className="row">
                  <form action={decideSuggestionAction.bind(null, a.id, "share")}><button className="btn">Share with {label.get(a.coacheeId) ?? "them"}</button></form>
                  <form action={decideSuggestionAction.bind(null, a.id, "dismiss")}><button className="btn ghost">Not useful</button></form>
                </div>
              </div>))}</div>
          )}
        </>
      ) : (
        <>
          {library.length === 0 ? <div className="panel"><p style={{ margin: 0 }}>Nothing here yet. <Link href="/resources?tab=add">Add a link</Link>, or let the app <Link href="/resources?tab=suggested">search for you</Link>.</p></div> : (
            <div className="grid">{library.map((r) => (
              <div key={r.id} className="card">
                <span className="pill">{KIND_LABEL[r.kind] ?? "Link"}</span> <span className="note">{r.source}</span>{r.origin === "ai" ? <span className="pill" style={{ marginInlineStart: 6 }}>Found by the app</span> : null}
                <h3 style={{ margin: "8px 0 4px" }}><a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></h3>
                {r.note ? <p className="note" style={{ margin: "0 0 6px" }}>{r.note}</p> : null}
                <p style={{ margin: "0 0 8px", fontSize: 14 }}><b>Shared with:</b> {who(r)}</p>
                <details><summary className="note">Change who sees it</summary>
                  <form action={shareResourceAction.bind(null, r.id)} style={{ marginTop: 8 }}>
                    <input type="hidden" name="back" value="/resources" />
                    <label style={{ display: "block" }}><input type="radio" name="audience" value="all" defaultChecked={r.audience === "all"} /> All my coachees</label>
                    <label style={{ display: "block" }}><input type="radio" name="audience" value="selected" defaultChecked={r.audience !== "all"} /> Only these:</label>
                    {cs.map((c) => <label key={c.id} style={{ display: "block", marginInlineStart: 22 }}><input type="checkbox" name="c" value={c.id} defaultChecked={r.audienceRows.some((a) => a.coacheeId === c.id && a.state === "shared")} /> {c.label}</label>)}
                    <button className="btn ghost" style={{ marginTop: 8 }}>Save</button>
                  </form>
                </details>
                <form action={archiveResourceAction.bind(null, r.id)} style={{ marginTop: 8 }}><input type="hidden" name="back" value="/resources" /><button className="btn ghost">Remove</button></form>
              </div>))}</div>
          )}
        </>
      )}
    </Shell>
  );
}
