import { getDb } from "@/lib/db";
import { removePushSubscription, savePushSubscription } from "@/lib/phase2/push";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { token?: string; subscription?: { endpoint: string; keys: { p256dh: string; auth: string } } };
    await savePushSubscription(getDb(), String(b.token ?? ""), b.subscription as never);
    return Response.json({ ok: true });
  } catch (e) { return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 400 }); }
}
export async function DELETE(req: Request) {
  try {
    const b = (await req.json()) as { token?: string; endpoint?: string };
    await removePushSubscription(getDb(), String(b.token ?? ""), String(b.endpoint ?? ""));
    return Response.json({ ok: true });
  } catch (e) { return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 400 }); }
}
