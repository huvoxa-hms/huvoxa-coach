"use server";
import { redirect } from "next/navigation";
import { getCipher } from "@/lib/security/crypto";
import { submitContact, setContactStatus, KINDS } from "@/lib/contact/service";
import { requireAdmin } from "@/lib/auth/session";
import { adminEmails } from "@/lib/admin/admin";
import { sendEmail } from "@/lib/email";
import { db, str } from "./common";

/** Public form. Anyone can send it. Problems come back on the page; success goes to a thank-you state. */
export async function submitContactAction(f: FormData) {
  const kind = str(f, "kind");
  const back = (m: string) => redirect(`/contact?kind=${encodeURIComponent(kind || "find_coach")}&error=${encodeURIComponent(m)}`);
  try {
    await submitContact(db(), getCipher(), {
      kind, name: str(f, "name"), email: str(f, "email"), phone: str(f, "phone"), country: str(f, "country"), city: str(f, "city"),
      mode: str(f, "mode"), language: str(f, "language"), topic: str(f, "topic"), message: str(f, "message"), org: str(f, "org"),
      agreed: f.get("agreed") === "on", honeypot: str(f, "website"),
    });
  } catch (e) { return back(e instanceof Error ? e.message : "Something went wrong"); }
  // A short notice to the administrators. No personal details in the email.
  const label = KINDS.find(([k]) => k === kind)?.[1] ?? "A message";
  if (!str(f, "website")) for (const to of adminEmails()) await sendEmail({ to, subject: "New enquiry on Huvoxa Coach", text: `${label}.\n\nOpen the Administration page to read and answer it.` }).catch(() => {});
  redirect("/contact?sent=1");
}

export async function handleContactAction(id: string, status: "new" | "handled") {
  await requireAdmin();
  await setContactStatus(db(), id, status);
  redirect("/admin#enquiries");
}
