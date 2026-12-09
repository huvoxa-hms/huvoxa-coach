import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach } from "./helpers";
import { coachProfiles, creditLedger, payments } from "@/lib/db/schema";
import { completeCheckout, handlePayPalEvent, startCheckout } from "@/lib/billing/billing";
import { HttpPayPal, type PayPalClient } from "@/lib/billing/paypal";
import { getPack } from "@/lib/billing/packs";

function fake(over: Partial<PayPalClient> & { capture?: Awaited<ReturnType<PayPalClient["captureOrder"]>> } = {}): PayPalClient {
  return {
    createOrder: async () => ({ orderId: "ORDER1", approveUrl: "https://paypal.test/approve" }),
    captureOrder: async () => over.capture ?? { status: "COMPLETED", captureId: "CAP1", currency: "USD", amountMinor: getPack("starter")!.amountMinor },
    verifyWebhook: async () => true, ...over,
  };
}
const balance = async (db: Awaited<ReturnType<typeof createTestDb>>, id: string) => (await db.select().from(coachProfiles).where(eq(coachProfiles.userId, id)))[0]!.creditsBalance;

describe("PayPal credits", () => {
  it("adds credits once after a correct capture, and logs it", async () => {
    const db = await createTestDb(); const c = await makeCoach(db, { credits: 0 });
    const { approveUrl } = await startCheckout(db, fake(), c.actor, "starter", "https://x.test");
    expect(approveUrl).toContain("paypal");
    expect((await completeCheckout(db, fake(), c.actor, "ORDER1")).credits).toBe(50);
    expect((await completeCheckout(db, fake(), c.actor, "ORDER1")).alreadyDone).toBe(true); // refreshing the return page
    expect(await balance(db, c.id)).toBe(50);
    expect((await db.select().from(creditLedger)).length).toBe(1);
  });

  it("does not add credits when the amount or currency differs, or the capture is not complete", async () => {
    const db = await createTestDb(); const c = await makeCoach(db, { credits: 0 });
    await startCheckout(db, fake(), c.actor, "starter", "https://x.test");
    await expect(completeCheckout(db, fake({ capture: { status: "COMPLETED", captureId: "C", currency: "USD", amountMinor: 1 } }), c.actor, "ORDER1")).rejects.toThrow(/did not match/);
    expect(await balance(db, c.id)).toBe(0);
    const c2 = await makeCoach(db, { credits: 0 });
    await startCheckout(db, fake({ createOrder: async () => ({ orderId: "ORDER2", approveUrl: "u" }) }), c2.actor, "starter", "https://x.test");
    await expect(completeCheckout(db, fake({ capture: { status: "PAYER_ACTION_REQUIRED", captureId: null, currency: null, amountMinor: null } }), c2.actor, "ORDER2")).rejects.toThrow(/not completed/);
    expect(await balance(db, c2.id)).toBe(0);
  });

  it("uses our own prices and refuses unknown packs and other coaches' orders", async () => {
    const db = await createTestDb(); const c = await makeCoach(db, { credits: 0 }); const other = await makeCoach(db);
    await expect(startCheckout(db, fake(), c.actor, "free-lunch", "https://x.test")).rejects.toThrow(/Unknown/);
    await startCheckout(db, fake(), c.actor, "starter", "https://x.test");
    const [p] = await db.select().from(payments);
    expect(p!.amountMinor).toBe(getPack("starter")!.amountMinor);
    await expect(completeCheckout(db, fake(), other.actor, "ORDER1")).rejects.toThrow(/not found/);
  });

  it("the webhook covers a closed tab, and never double-counts with the return page", async () => {
    const db = await createTestDb(); const c = await makeCoach(db, { credits: 0 });
    await startCheckout(db, fake(), c.actor, "starter", "https://x.test");
    const ev = { event_type: "PAYMENT.CAPTURE.COMPLETED", resource: { id: "CAP1", status: "COMPLETED", amount: { currency_code: "USD", value: "25.00" }, supplementary_data: { related_ids: { order_id: "ORDER1" } } } };
    expect((await handlePayPalEvent(db, ev)).handled).toBe(true);
    expect(await balance(db, c.id)).toBe(50);
    await handlePayPalEvent(db, ev);
    expect((await completeCheckout(db, fake(), c.actor, "ORDER1")).credits).toBe(0);
    expect(await balance(db, c.id)).toBe(50);
    expect((await handlePayPalEvent(db, { ...ev, resource: { ...ev.resource, amount: { currency_code: "USD", value: "1.00" } } })).handled).toBe(false);
    expect((await handlePayPalEvent(db, { event_type: "OTHER" })).handled).toBe(false);
  });

  it("the HTTP client sends our amount and parses PayPal's replies", async () => {
    const calls: { url: string; body?: string }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body as string });
      if (url.includes("/oauth2/token")) return new Response(JSON.stringify({ access_token: "T" }));
      if (url.endsWith("/v2/checkout/orders")) return new Response(JSON.stringify({ id: "O9", links: [{ rel: "payer-action", href: "https://paypal.test/pay" }] }));
      if (url.includes("/capture")) return new Response(JSON.stringify({ status: "COMPLETED", purchase_units: [{ payments: { captures: [{ id: "K", status: "COMPLETED", amount: { currency_code: "USD", value: "25.00" } }] } }] }));
      return new Response(JSON.stringify({ verification_status: "SUCCESS" }));
    }) as unknown as typeof fetch;
    const pp = new HttpPayPal("id", "secret", false, "WH", f);
    const o = await pp.createOrder({ referenceId: "r", currency: "USD", amountMinor: 2500, returnUrl: "r", cancelUrl: "c", description: "d" });
    expect(o).toEqual({ orderId: "O9", approveUrl: "https://paypal.test/pay" });
    expect(calls.find((c) => c.url.endsWith("/orders"))!.body).toContain('"value":"25.00"');
    expect(calls[0]!.url).toContain("sandbox");
    expect(await pp.captureOrder("O9")).toEqual({ status: "COMPLETED", captureId: "K", currency: "USD", amountMinor: 2500 });
    expect(await pp.verifyWebhook({ headers: {}, body: "{}" })).toBe(true);
    expect(await new HttpPayPal("id", "s", false, "", f).verifyWebhook({ headers: {}, body: "{}" })).toBe(false);
  });
});
