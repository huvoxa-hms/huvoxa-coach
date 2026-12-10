import { getDb } from "@/lib/db";
import { getStorage } from "@/lib/pipeline/byo-storage";
import { getCipher } from "@/lib/security/crypto";
import { sweepDueRecordings } from "@/lib/retention/audio";
import { safeEqual } from "@/lib/security/crypto";
import { purgeExpiredTranscripts } from "@/lib/rehearsal/service";

export const dynamic = "force-dynamic";

/** Backstop for spec s17: any audio still present after 24 hours is deleted. Called by the scheduler in vercel.json. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || !safeEqual(given, secret)) return new Response("Unauthorized", { status: 401 });
  const result = await sweepDueRecordings(getDb(), getStorage(getDb(), getCipher()));
  const transcriptsDeleted = await purgeExpiredTranscripts(getDb());
  return Response.json({ ...result, transcriptsDeleted });
}
