import { getDb } from "@/lib/db";
import { requireCoach } from "@/lib/auth/session";
import { removeCoachPush, saveCoachPush } from "@/lib/phase2/push";

export const dynamic = "force-dynamic";

/** The signed-in coach turns message notifications on or off for this device. */
export async function POST(req: Request) {
  try {
    const { actor } = await requireCoach();
    const b = (await req.json()) as { subscription?: { endpoint: string; keys: { p256dh: string; auth: string } } };
    await saveCoachPush(getDb(), actor.userId, b.subscription as never);
    return Response.json({ ok: true });
  } catch (e) { return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 400 }); }
}
export async function DELETE(req: Request) {
  try {
    const { actor } = await requireCoach();
    const b = (await req.json()) as { endpoint?: string };
    await removeCoachPush(getDb(), actor.userId, String(b.endpoint ?? ""));
    return Response.json({ ok: true });
  } catch (e) { return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 400 }); }
}
