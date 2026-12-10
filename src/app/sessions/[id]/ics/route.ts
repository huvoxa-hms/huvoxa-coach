import { getDb } from "@/lib/db";
import { requireCoach } from "@/lib/auth/session";
import { sessionForIcs } from "@/lib/schedule/service";
import { buildIcs } from "@/lib/schedule/ics";

export const dynamic = "force-dynamic";

/** A calendar file for the coach. Only the coach who owns the session can download it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor } = await requireCoach();
  const r = await sessionForIcs(getDb(), actor, id).catch(() => null);
  if (!r) return new Response("Not found", { status: 404 });
  const { session: s, label } = r;
  const ics = buildIcs({ uid: s.id, start: s.scheduledAt!, minutes: s.durationMinutes, title: `Coaching: ${label}, session ${s.number}`, place: s.place });
  return new Response(ics, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="session-${s.number}.ics"`, "cache-control": "no-store" } });
}
