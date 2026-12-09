import { getDb } from "@/lib/db";
import { safeEqual } from "@/lib/security/crypto";
import { sendDueReminders, WebPushSender } from "@/lib/phase2/push";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Daily reminder run. Sends the generic push to coachees who have something waiting. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || !safeEqual(given, secret)) return new Response("Unauthorized", { status: 401 });
  if (!process.env.VAPID_PRIVATE_KEY) return Response.json({ skipped: "Push is not configured" });
  return Response.json(await sendDueReminders(getDb(), new WebPushSender()));
}
