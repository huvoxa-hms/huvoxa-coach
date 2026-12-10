import { getDb } from "@/lib/db";
import { startRehearsal } from "@/lib/rehearsal/service";

export const dynamic = "force-dynamic";

/** Starts the one allowed call. Auth is the private link token, checked again inside. Returns a short-lived key, never the real API key. */
export async function POST(_req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  try {
    const s = await startRehearsal(getDb(), token, id);
    return Response.json(s, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Could not start" }, { status: 400, headers: { "cache-control": "no-store" } });
  }
}
