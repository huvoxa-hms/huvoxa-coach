import { getDb } from "@/lib/db";
import { R2Storage } from "@/lib/pipeline/storage";
import { sweepDueRecordings } from "@/lib/retention/audio";
import { safeEqual } from "@/lib/security/crypto";

export const dynamic = "force-dynamic";

/** Backstop for spec s17: any audio still present after 24 hours is deleted. Called by the scheduler in vercel.json. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || !safeEqual(given, secret)) return new Response("Unauthorized", { status: 401 });
  const result = await sweepDueRecordings(getDb(), R2Storage.fromEnv());
  return Response.json(result);
}
