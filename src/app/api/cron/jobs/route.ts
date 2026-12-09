import { runDueJobs } from "@/lib/jobs/queue";
import { pipelineDeps } from "@/app/actions/common";
import { safeEqual } from "@/lib/security/crypto";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Worker tick: picks up queued recordings. Called by the scheduler and also right after a recording finishes. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || !safeEqual(given, secret)) return new Response("Unauthorized", { status: 401 });
  return Response.json(await runDueJobs(pipelineDeps()));
}
