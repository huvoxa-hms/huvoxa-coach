import Link from "next/link";
import { and, eq, isNull } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { coachees } from "@/lib/db/schema";
import { billable, getProfile, listInvoices, money } from "@/lib/billings/service";
import { billingsAction } from "@/app/actions/billings";

export const metadata = { title: "Billings" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ coachee?: string; from?: string; to?: string; error?: string; done?: string }> }) {
  const sp = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const profile = await getProfile(db, getCipher(), actor.userId);
  const people = await db.select({ id: coachees.id, label: coachees.label }).from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt)));
  const from = sp.from ? new Date(sp.from) : undefined;
  const to = sp.to ? new Date(`${sp.to}T23:59:59`) : undefined;
  const rows = await billable(db, actor, { coacheeId: sp.coachee || undefined, from, to });
  const invs = await listInvoices(db, getCipher(), actor);
  const total = rows.reduce((a, r) => a + r.amountCents, 0), paid = rows.filter((r) => r.paidAt).reduce((a, r) => a + r.amountCents, 0);
  const cur = profile.currency;
  const open = rows.filter((r) => !r.invoiceId);
  return (
    <Shell name={name}>
      <div className="hero"><span className="eyebrow">Your practice</span><h1>Billings</h1>
        <p className="lead" style={{ maxWidth: "58ch" }}>Sessions you marked billable. Pick a coachee and period for a statement, mark sessions paid, or turn them into an invoice that is emailed to your client.</p>
        <div className="row"><Link className="btn ghost" href="/billings/setup">Invoice set-up</Link></div></div>
      {sp.error ? <div className="alert bad" role="alert">{sp.error}</div> : null}
      {sp.done ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>{sp.done === "statement" ? "Statement emailed." : "Saved."}</div> : null}
      {!profile.saved ? <div className="alert">Set up your invoice details first (<Link href="/billings/setup">here</Link>) so invoices carry your name, bank details and currency.</div> : null}
      <div className="panel"><h2>Statement</h2>
        <form method="get" className="row" style={{ flexWrap: "wrap", gap: 8, alignItems: "end" }}>
          <label className="f">Coachee<select name="coachee" defaultValue={sp.coachee ?? ""}><option value="">All coachees</option>{people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
          <label className="f">From<input type="date" name="from" defaultValue={sp.from} /></label>
          <label className="f">To<input type="date" name="to" defaultValue={sp.to} /></label>
          <button className="btn">Show</button>
        </form>
        <div className="grid" style={{ margin: "12px 0" }}>
          <div className="card"><div className="note">Billed</div><h3 style={{ margin: 0 }}>{money(total, cur)}</h3></div>
          <div className="card"><div className="note">Paid</div><h3 style={{ margin: 0 }}>{money(paid, cur)}</h3></div>
          <div className="card"><div className="note">Outstanding</div><h3 style={{ margin: 0 }}>{money(total - paid, cur)}</h3></div>
        </div>
        {rows.length === 0 ? <p className="note">No billable sessions here yet. Tick Billable on a session in a coachee&rsquo;s Sessions tab.</p> : (
          <form action={sp.coachee ? billingsAction.bind(null, sp.coachee) : undefined}>
            <input type="hidden" name="from" value={sp.from ?? ""} /><input type="hidden" name="to" value={sp.to ?? ""} />
            <table className="t"><thead><tr><th></th><th>Coachee</th><th>Session</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead><tbody>
              {rows.map((r) => (
                <tr key={r.id}><td><input type="checkbox" name="s" value={r.id} aria-label={`Select session ${r.number}`} /></td><td>{r.coachee}</td><td>{r.number}</td><td>{r.when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</td><td>{money(r.amountCents, cur)}</td>
                  <td>{r.paidAt ? <span className="pill ok">Paid</span> : <span className="pill">Outstanding</span>}{r.invoiceId ? <> <Link className="note" href={`/billings/invoice/${r.invoiceId}`}>invoice</Link></> : null}</td></tr>
              ))}
            </tbody></table>
            {sp.coachee ? (
              <>
                {profile.data.askFields.length ? <div style={{ marginTop: 10 }}><p className="note">Asked for each invoice:</p>{profile.data.askFields.map((q) => <label className="f" key={q}>{q}<input name="askv" /></label>)}</div> : null}
                <div className="row" style={{ marginTop: 10, flexWrap: "wrap" }}>
                  <button className="btn" name="do" value="paid">Mark paid</button>
                  <button className="btn ghost" name="do" value="unpaid">Mark unpaid</button>
                  <button className="btn" name="do" value="invoice" disabled={open.length === 0}>Create invoice</button>
                  <button className="btn ghost" name="do" value="statement">Email statement</button>
                </div>
              </>
            ) : <p className="note" style={{ marginTop: 8 }}>Choose one coachee above to mark paid, invoice or email a statement.</p>}
          </form>
        )}
      </div>
      <div className="panel"><h2>Invoices</h2>
        {invs.length === 0 ? <p className="note">None yet.</p> : <table className="t"><thead><tr><th>Number</th><th>To</th><th>Total</th><th>Sent</th></tr></thead><tbody>
          {invs.map((i) => <tr key={i.id}><td><Link href={`/billings/invoice/${i.id}`}>{i.number}</Link></td><td>{i.to || "–"}</td><td>{money(i.totalCents, i.currency)}</td><td>{i.sentAt ? i.sentAt.toLocaleDateString("en-GB") : "Not sent"}</td></tr>)}
        </tbody></table>}
      </div>
    </Shell>
  );
}
