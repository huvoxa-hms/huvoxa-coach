import { getDb } from "@/lib/db";
import { handlePayPalEvent } from "@/lib/billing/billing";
import { HttpPayPal } from "@/lib/billing/paypal";

export const dynamic = "force-dynamic";

/** PayPal webhook. Set the event PAYMENT.CAPTURE.COMPLETED. Every call is verified with PayPal before anything is done. */
export async function POST(req: Request) {
  const body = await req.text();
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
  const ok = await HttpPayPal.fromEnv().verifyWebhook({ headers, body }).catch(() => false);
  if (!ok) return new Response("Invalid", { status: 400 });
  const r = await handlePayPalEvent(getDb(), JSON.parse(body));
  return Response.json(r);
}
