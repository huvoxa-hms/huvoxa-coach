/** Sends email through Resend's HTTP API. In development without a key, the message is printed instead. */
export async function sendEmail(m: { to: string; subject: string; text: string }): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`[email not sent: RESEND_API_KEY missing] to=${m.to} subject=${m.subject}\n${m.text}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "Huvoxa Coach <coach@huvoxa.io>", to: m.to, subject: m.subject, text: m.text }),
  });
  if (!res.ok) throw new Error(`Email failed (${res.status})`);
}
