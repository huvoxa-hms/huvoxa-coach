import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { pairingStatus } from "@/lib/phase2/consent-portal";

export const dynamic = "force-dynamic";

/** The coach's pairing screen polls this every couple of seconds. Only the coach who made the pairing can read it. */
export async function GET(req: Request) {
  const { actor } = await requireCoach();
  const invite = new URL(req.url).searchParams.get("invite") ?? "";
  try {
    return Response.json({ status: await pairingStatus(getDb(), actor, invite) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "not found" }, { status: 404 });
  }
}
