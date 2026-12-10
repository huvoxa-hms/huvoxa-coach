import { getDb } from "@/lib/db";
import { safeEqual, getCipher } from "@/lib/security/crypto";
import { sendDueReminders, WebPushSender } from "@/lib/phase2/push";
import { getContacts, contactsConfigured } from "@/lib/contacts/store";
import { sendEmailReminders } from "@/lib/reminders/service";
import { sendEmail } from "@/lib/email";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Daily reminder run: generic push to coachees who have something waiting, then reminder emails (coachees and 360 raters). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || !safeEqual(given, secret)) return new Response("Unauthorized", { status: 401 });
  const db = getDb();
  const push = process.env.VAPID_PRIVATE_KEY ? await sendDueReminders(db, new WebPushSender()) : { skipped: "Push is not configured" };
  const email = contactsConfigured() && process.env.RESEND_API_KEY ? await sendEmailReminders(db, getCipher(), getContacts(), sendEmail) : { skipped: "Email reminders are not configured" };
  return Response.json({ push, email });
}
