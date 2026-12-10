import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { randomBytes } from "node:crypto";
import { DEFAULT_MODEL } from "@/lib/ai/models";

/**
 * Harmless tests of each outside service, so a wrong key shows up now and not during a real session.
 * Results say only pass or fail and an HTTP status. No key or response body is ever shown.
 * Anthropic: one tiny request (a fraction of a cent). R2: writes and deletes a 1-byte file. Deepgram and PayPal: read-only.
 */
export type Check = { name: string; ok: boolean; detail: string };
const set = (k: string) => !!process.env[k];
const miss = (names: string[]) => names.filter((n) => !set(n));

async function run(name: string, needs: string[], fn: () => Promise<string>): Promise<Check> {
  const m = miss(needs);
  if (m.length) return { name, ok: false, detail: `Missing: ${m.join(", ")}` };
  try { return { name, ok: true, detail: await fn() }; } catch (e) { return { name, ok: false, detail: (e as Error).message.slice(0, 200) }; }
}

export async function runChecks(): Promise<Check[]> {
  return Promise.all([
    run("Anthropic key", ["ANTHROPIC_API_KEY"], async () => {
      const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": process.env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ model: DEFAULT_MODEL, max_tokens: 1, messages: [{ role: "user", content: "ok" }] }) });
      if (!r.ok) throw new Error(`Anthropic answered ${r.status}${r.status === 404 ? " (model not available to this key)" : r.status === 401 ? " (key rejected)" : ""}`);
      return `Works (model ${DEFAULT_MODEL})`;
    }),
    run("Deepgram key", ["DEEPGRAM_API_KEY"], async () => {
      const r = await fetch("https://api.deepgram.com/v1/projects", { headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}` } });
      if (!r.ok) throw new Error(`Deepgram answered ${r.status}${r.status === 401 || r.status === 403 ? " (key rejected)" : ""}`);
      return `Works. Transcription provider is "${process.env.TRANSCRIPTION_PROVIDER ?? "mock"}"`;
    }),
    run("Cloudflare R2 (audio storage)", ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"], async () => {
      const s3 = new S3Client({ region: "auto", endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! } });
      const Key = `healthcheck/${randomBytes(6).toString("hex")}`;
      await s3.send(new PutObjectCommand({ Bucket: process.env.R2_BUCKET!, Key, Body: new Uint8Array([1]) }));
      await s3.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET!, Key }));
      return "Can write and delete in the bucket";
    }),
    run("PayPal sign-in and webhook", ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_WEBHOOK_ID"], async () => {
      const live = process.env.PAYPAL_ENV === "live";
      const base = live ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
      const t = await fetch(`${base}/v1/oauth2/token`, { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
      if (!t.ok) throw new Error(`PayPal sign-in failed (${t.status}). Check that the keys match the mode "${live ? "live" : "sandbox"}"`);
      const token = ((await t.json()) as { access_token: string }).access_token;
      const w = await fetch(`${base}/v1/notifications/webhooks/${encodeURIComponent(process.env.PAYPAL_WEBHOOK_ID!)}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!w.ok) throw new Error(`Keys work, but PayPal does not know this Webhook ID (${w.status}). It must be from the same app and mode`);
      const url = ((await w.json()) as { url?: string }).url ?? "";
      const expected = `${(process.env.APP_URL ?? "").replace(/\/$/, "")}/api/paypal/webhook`;
      if (url !== expected) throw new Error(`Webhook points to a different address than ${expected}`);
      return `Works in ${live ? "live" : "sandbox"} mode, webhook address is correct`;
    }),
    run("Email (Resend)", ["RESEND_API_KEY"], async () => {
      const r = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` } });
      // A sending-only key cannot list domains (401 restricted). That still proves the key is recognised.
      if (r.status === 401 && (await r.text()).includes("restricted")) return "Key recognised (sending-only)";
      if (!r.ok) throw new Error(`Resend answered ${r.status}`);
      return "Works";
    }),
    run("Contacts database", ["CONTACTS_DATABASE_URL", "CONTACTS_ENCRYPTION_KEY"], async () => {
      const { getContacts } = await import("@/lib/contacts/store");
      await getContacts().has("coachee", "healthcheck");
      return "Reachable";
    }),
  ]);
}
