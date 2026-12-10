import { getDb } from "@/lib/db";
import { nextSessionForCoachee } from "@/lib/schedule/service";
import { buildIcs } from "@/lib/schedule/ics";

export const dynamic = "force-dynamic";

/** The coachee's calendar file. Auth is the private link token, checked again inside. It holds only time, length and place. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const n = await nextSessionForCoachee(getDb(), token).catch(() => null);
  if (!n) return new Response("Not found", { status: 404 });
  const ics = buildIcs({ uid: n.id, start: n.startsAt, minutes: n.minutes, title: `Coaching session with ${n.coachName}`, place: n.place });
  return new Response(ics, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="coaching-session.ics"', "cache-control": "no-store" } });
}
