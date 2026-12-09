import { NextResponse } from "next/server";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { completeCheckout } from "@/lib/billing/billing";
import { HttpPayPal } from "@/lib/billing/paypal";

export const dynamic = "force-dynamic";

/** PayPal sends the coach back here with ?token=<order id>. We capture the payment and add the credits. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const base = process.env.APP_URL ?? url.origin;
  const { actor } = await requireCoach();
  const orderId = url.searchParams.get("token");
  if (!orderId) return NextResponse.redirect(`${base}/billing?error=${encodeURIComponent("Missing payment reference")}`);
  try {
    const r = await completeCheckout(getDb(), HttpPayPal.fromEnv(), actor, orderId);
    return NextResponse.redirect(`${base}/billing?paid=${r.credits}`);
  } catch (e) {
    return NextResponse.redirect(`${base}/billing?error=${encodeURIComponent((e as Error).message)}`);
  }
}
