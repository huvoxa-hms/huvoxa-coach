"use server";

import { redirect } from "next/navigation";
import { blockDemo } from "@/lib/demo/guard";
import { requireCoach } from "@/lib/auth/session";
import { getCipher } from "@/lib/security/crypto";
import { db, fail, str } from "./common";
import { billable, createInvoice, getProfile, markPaid, saveInvoiceTo, saveProfile, sendInvoice, setBillable, statementText, type Field } from "@/lib/billings/service";
import { sendEmail } from "@/lib/email";
import { getInvoiceTo, setInvoicingEnabled } from "@/lib/billings/service";

export async function setBillableAction(coacheeId: string, sessionId: string, f: FormData) {
  const { actor } = await requireCoach();
  const on = f.get("billable") === "on";
  const raw = str(f, "amount");
  try { await setBillable(db(), actor, sessionId, on, raw === "" ? null : Number(raw)); } catch (e) { return fail(`/coachees/${coacheeId}?tab=sessions`, e); }
  redirect(`/coachees/${coacheeId}?tab=sessions`);
}

export async function saveProfileAction(f: FormData) {
  const { actor } = await requireCoach();
  const labels = f.getAll("fl").map(String), values = f.getAll("fv").map(String);
  try {
    await saveProfile(db(), getCipher(), actor, {
      currency: str(f, "currency"), prefix: str(f, "prefix"),
      data: { businessName: str(f, "businessName"), address: str(f, "address"), email: str(f, "email"), bank: str(f, "bank"), taxNumber: str(f, "taxNumber"), note: str(f, "note"),
        fixedFields: labels.map((label, i) => ({ label, value: values[i] ?? "" })), askFields: f.getAll("ask").map(String) },
    });
  } catch (e) { return fail("/billings/setup", e); }
  redirect("/billings/setup?saved=1");
}

export async function setInvoicingEnabledAction(coacheeId: string, f: FormData) {
  await blockDemo();
  const { actor } = await requireCoach();
  try { await setInvoicingEnabled(db(), actor, coacheeId, f.get("enabled") === "on"); } catch (e) { return fail(`/coachees/${coacheeId}?tab=setup`, e); }
  redirect(`/coachees/${coacheeId}?tab=setup`);
}
export async function saveInvoiceToAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try { await saveInvoiceTo(db(), getCipher(), actor, coacheeId, { name: str(f, "name"), details: str(f, "details"), email: str(f, "email"), tax: str(f, "tax") }); } catch (e) { return fail(`/coachees/${coacheeId}?tab=setup`, e); }
  redirect(`/coachees/${coacheeId}?tab=setup`);
}

/** One form, several buttons: mark paid, mark unpaid, create invoice, email statement. */
export async function billingsAction(coacheeId: string, f: FormData) {
  await blockDemo();
  const { actor } = await requireCoach();
  const back = `/billings?coachee=${coacheeId}${str(f, "from") ? `&from=${str(f, "from")}` : ""}${str(f, "to") ? `&to=${str(f, "to")}` : ""}`;
  const ids = f.getAll("s").map(String);
  const act = str(f, "do");
  try {
    if (act === "paid" || act === "unpaid") await markPaid(db(), actor, ids, act === "paid");
    else if (act === "invoice") {
      const profile = await getProfile(db(), getCipher(), actor.userId);
      const asked: Field[] = profile.data.askFields.map((label, i) => ({ label, value: f.getAll("askv")[i]?.toString() ?? "" }));
      const id = await createInvoice(db(), getCipher(), actor, { coacheeId, sessionIds: ids, asked });
      redirect(`/billings/invoice/${id}`);
    } else if (act === "statement") {
      const to = await getInvoiceTo(db(), getCipher(), actor, coacheeId);
      if (!to.email) throw new Error("Add an invoice email address for this coachee first");
      const profile = await getProfile(db(), getCipher(), actor.userId);
      const rows = (await billable(db(), actor, { coacheeId })).filter((r) => ids.length === 0 || ids.includes(r.id));
      const text = statementText(to.name || rows[0]?.coachee || "Client", rows, profile.currency, new Date().toLocaleDateString("en-GB"));
      await sendEmail({ to: to.email, subject: `Statement from ${profile.data.businessName || "your coach"}`, text });
    }
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
    return fail(back, e);
  }
  redirect(`${back}&done=${act}`);
}

export async function sendInvoiceAction(invoiceId: string) {
  await blockDemo();
  const { actor } = await requireCoach();
  try { await sendInvoice(db(), getCipher(), actor, invoiceId); } catch (e) { return fail(`/billings/invoice/${invoiceId}`, e); }
  redirect(`/billings/invoice/${invoiceId}?sent=1`);
}
