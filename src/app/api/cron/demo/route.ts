import { getDb } from "@/lib/db";
import { safeEqual } from "@/lib/security/crypto";
import { resetDemo } from "@/lib/demo/provision";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Nightly: put the public demo back exactly as it was, with fresh credits. Same auth as the other cron routes. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || !safeEqual(given, secret)) return new Response("Unauthorized", { status: 401 });
  await resetDemo(getDb());
  return Response.json({ ok: true });
}
