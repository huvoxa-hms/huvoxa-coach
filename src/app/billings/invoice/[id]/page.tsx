import Link from "next/link";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { getInvoice, money } from "@/lib/billings/service";
import { sendInvoiceAction } from "@/app/actions/billings";

export const metadata = { title: "Invoice" };
export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; sent?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { actor, name } = await requireCoach();
  const { row, snap: s } = await getInvoice(getDb(), getCipher(), actor, id);
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow"><Link href="/billings">Billings</Link></span><h1>Invoice {s.number}</h1></div>
      {sp.error ? <div className="alert bad" role="alert">{sp.error}</div> : null}
      {sp.sent ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Emailed to {s.to.email}, with a copy to you.</div> : null}
      <div className="panel">
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <div><b>{s.from.businessName}</b><div className="note" style={{ whiteSpace: "pre-line" }}>{s.from.address}{s.from.taxNumber ? `\nTax number: ${s.from.taxNumber}` : ""}{s.from.fixedFields.map((f) => `\n${f.label}: ${f.value}`).join("")}</div></div>
          <div style={{ textAlign: "end" }}><b>To: {s.to.name || "Client"}</b><div className="note" style={{ whiteSpace: "pre-line" }}>{s.to.details}{s.to.tax ? `\nTax number: ${s.to.tax}` : ""}{s.asked.map((f) => `\n${f.label}: ${f.value}`).join("")}</div><div className="note">{s.issuedOn}</div></div>
        </div>
        <table className="t" style={{ marginTop: 12 }}><tbody>
          {s.lines.map((l, i) => <tr key={i}><td>{l.description}</td><td style={{ textAlign: "end" }}>{money(l.amountCents, s.currency)}</td></tr>)}
          <tr><td><b>Total</b></td><td style={{ textAlign: "end" }}><b>{money(s.totalCents, s.currency)}</b></td></tr>
        </tbody></table>
        {s.from.bank ? <p className="note" style={{ whiteSpace: "pre-line" }}>Payment details:{"\n"}{s.from.bank}</p> : null}
        {s.from.note ? <p className="note">{s.from.note}</p> : null}
        <div className="row" style={{ marginTop: 10 }}>
          {s.to.email ? <form action={sendInvoiceAction.bind(null, row.id)}><button className="btn">{row.sentAt ? "Email again" : "Email invoice"}</button></form> : <span className="note">Add an invoice email for this coachee (coachee, Setup tab) to email it.</span>}
          {row.sentAt ? <span className="pill ok">Sent {row.sentAt.toLocaleDateString("en-GB")}</span> : null}
        </div>
      </div>
    </Shell>
  );
}
