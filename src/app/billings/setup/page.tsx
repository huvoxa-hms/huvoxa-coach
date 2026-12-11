import Link from "next/link";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { getProfile } from "@/lib/billings/service";
import { saveProfileAction } from "@/app/actions/billings";

export const metadata = { title: "Invoice set-up" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const sp = await searchParams;
  const { actor, name } = await requireCoach();
  const p = await getProfile(getDb(), getCipher(), actor.userId);
  const d = p.data;
  const fixed = [...d.fixedFields, { label: "", value: "" }, { label: "", value: "" }];
  const asks = [...d.askFields, "", ""];
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow"><Link href="/billings">Billings</Link></span><h1>Invoice set-up</h1><p className="lead">Set this up once. Every invoice carries these details. Fields you add under &ldquo;Ask every time&rdquo; (for example a purchase order number) are requested when you create an invoice.</p></div>
      {sp.error ? <div className="alert bad" role="alert">{sp.error}</div> : null}
      {sp.saved ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Saved.</div> : null}
      <form action={saveProfileAction} className="panel">
        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          <label className="f">Currency (three letters)<input name="currency" defaultValue={p.currency} maxLength={3} style={{ width: 90 }} /></label>
          <label className="f">Invoice number prefix<input name="prefix" defaultValue={p.prefix} maxLength={10} style={{ width: 110 }} /></label>
        </div>
        <label className="f">Invoice from (your name or business)<input name="businessName" defaultValue={d.businessName} style={{ width: "100%" }} /></label>
        <label className="f">Address<textarea name="address" rows={3} defaultValue={d.address} /></label>
        <label className="f">Your billing email<input name="email" type="email" defaultValue={d.email} style={{ width: "100%" }} /></label>
        <label className="f">VAT or tax number (optional)<input name="taxNumber" defaultValue={d.taxNumber} /></label>
        <label className="f">Bank details for payment<textarea name="bank" rows={4} defaultValue={d.bank} /></label>
        <h3>Extra fixed fields</h3><p className="note">Anything else that should be on every invoice, such as a company registration number.</p>
        {fixed.map((f, i) => <div className="row" key={i} style={{ gap: 8 }}><input name="fl" placeholder="Label" defaultValue={f.label} /><input name="fv" placeholder="Value" defaultValue={f.value} /></div>)}
        <h3>Ask every time</h3><p className="note">Labels only. You fill in the value when you create each invoice.</p>
        {asks.map((a, i) => <div key={i}><input name="ask" placeholder="For example: Purchase order number" defaultValue={a} style={{ width: "100%", marginBottom: 6 }} /></div>)}
        <label className="f">Note at the bottom of every invoice (optional)<textarea name="note" rows={2} defaultValue={d.note} /></label>
        <div className="row" style={{ marginTop: 10 }}><button className="btn">Save</button></div>
      </form>
    </Shell>
  );
}
