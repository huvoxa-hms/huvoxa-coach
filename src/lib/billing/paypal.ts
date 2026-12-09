/**
 * PayPal Orders v2 (REST). The server creates the order, the coach approves it on PayPal, and the server captures it.
 * Amounts are always taken from our own pack list, never from the browser. Written from PayPal's public documentation:
 * test in the PayPal sandbox (PAYPAL_ENV=sandbox) before going live.
 */
export interface PayPalClient {
  createOrder(input: { referenceId: string; currency: string; amountMinor: number; returnUrl: string; cancelUrl: string; description: string }): Promise<{ orderId: string; approveUrl: string }>;
  captureOrder(orderId: string): Promise<{ status: string; captureId: string | null; currency: string | null; amountMinor: number | null }>;
  verifyWebhook(input: { headers: Record<string, string>; body: string }): Promise<boolean>;
}

const toValue = (minor: number) => (minor / 100).toFixed(2);
const toMinor = (v: string) => Math.round(parseFloat(v) * 100);

export class HttpPayPal implements PayPalClient {
  constructor(private clientId: string, private secret: string, private live: boolean, private webhookId: string, private fetcher: typeof fetch = fetch) {}
  static fromEnv() {
    return new HttpPayPal(process.env.PAYPAL_CLIENT_ID ?? "", process.env.PAYPAL_CLIENT_SECRET ?? "", process.env.PAYPAL_ENV === "live", process.env.PAYPAL_WEBHOOK_ID ?? "");
  }
  private get base() { return this.live ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com"; }

  private async token(): Promise<string> {
    if (!this.clientId || !this.secret) throw new Error("PayPal is not configured");
    const res = await this.fetcher(`${this.base}/v1/oauth2/token`, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${this.clientId}:${this.secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    });
    if (!res.ok) throw new Error(`PayPal sign-in failed (${res.status})`);
    return ((await res.json()) as { access_token: string }).access_token;
  }

  async createOrder(i: Parameters<PayPalClient["createOrder"]>[0]) {
    const res = await this.fetcher(`${this.base}/v2/checkout/orders`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json", "PayPal-Request-Id": i.referenceId },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{ reference_id: i.referenceId, description: i.description, amount: { currency_code: i.currency, value: toValue(i.amountMinor) } }],
        payment_source: { paypal: { experience_context: { return_url: i.returnUrl, cancel_url: i.cancelUrl, user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING", brand_name: "Huvoxa Coach" } } },
      }),
    });
    if (!res.ok) throw new Error(`PayPal could not start the payment (${res.status})`);
    const o = (await res.json()) as { id: string; links?: { rel: string; href: string }[] };
    const link = o.links?.find((l) => l.rel === "payer-action" || l.rel === "approve");
    if (!o.id || !link) throw new Error("PayPal did not return an approval link");
    return { orderId: o.id, approveUrl: link.href };
  }

  async captureOrder(orderId: string) {
    const res = await this.fetcher(`${this.base}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
      method: "POST", headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json", "PayPal-Request-Id": `capture-${orderId}` }, body: "{}",
    });
    if (!res.ok) throw new Error(`PayPal could not complete the payment (${res.status})`);
    const o = (await res.json()) as { status: string; purchase_units?: { payments?: { captures?: { id: string; status: string; amount: { currency_code: string; value: string } }[] } }[] };
    const cap = o.purchase_units?.[0]?.payments?.captures?.[0];
    return { status: cap && cap.status !== "COMPLETED" ? cap.status : o.status, captureId: cap?.id ?? null, currency: cap?.amount.currency_code ?? null, amountMinor: cap ? toMinor(cap.amount.value) : null };
  }

  /** Confirms a webhook really came from PayPal. */
  async verifyWebhook(i: { headers: Record<string, string>; body: string }) {
    if (!this.webhookId) return false;
    const h = (k: string) => i.headers[k] ?? i.headers[k.toLowerCase()] ?? "";
    const res = await this.fetcher(`${this.base}/v1/notifications/verify-webhook-signature`, {
      method: "POST", headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        auth_algo: h("paypal-auth-algo"), cert_url: h("paypal-cert-url"), transmission_id: h("paypal-transmission-id"), transmission_sig: h("paypal-transmission-sig"),
        transmission_time: h("paypal-transmission-time"), webhook_id: this.webhookId, webhook_event: JSON.parse(i.body),
      }),
    });
    if (!res.ok) return false;
    return ((await res.json()) as { verification_status?: string }).verification_status === "SUCCESS";
  }
}
