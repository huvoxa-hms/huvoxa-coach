"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";
import { isDemoEmail } from "@/lib/demo/access";
import { demoEnter } from "@/app/actions/demo";

/** Sign in without a password: a one-time link by email, or Face ID / fingerprint once it has been added. */
export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email")).trim();
    if (isDemoEmail(email)) {
      const d = await demoEnter(email);
      if (d.to) { window.location.href = d.to; return; }
      setBusy(false);
      return setError(d.error ?? "The demo is not available right now.");
    }
    const res = await authClient.signIn.magicLink({ email, callbackURL: "/dashboard", newUserCallbackURL: "/dashboard" });
    setBusy(false);
    if (res.error) return setError(res.error.message ?? "We could not send the link. Try again in a moment.");
    setSent(email);
  }

  async function biometric() {
    setBusy(true);
    setError(null);
    const r = await authClient.signIn.passkey();
    if (r?.error) { setError("Face ID or fingerprint did not work. Use the email link, then add it under Settings."); setBusy(false); } else window.location.href = "/dashboard";
  }

  return (
    <div className="au">
      <div className="au-card">
        <img src="/brand/huvoxa-logo.png" alt="huvoxa" className="au-logo" />
        <span className="au-sub">Coach</span>
        {sent ? (
          <>
            <h1>Check your email</h1>
            <p className="lead">We sent a sign-in link to <b>{sent}</b>. Open it on this device. It works once and expires in 10 minutes.</p>
            <div className="au-actions"><button className="btn ghost" type="button" onClick={() => setSent(null)}>Use a different email</button></div>
          </>
        ) : (
          <>
            <h1>{mode === "login" ? "Sign in" : "Welcome"}</h1>
            <p className="lead">No password. We email you a link, or you use your face or fingerprint.</p>
            {error ? <div className="alert bad" role="alert">{error}</div> : null}
            <button className="btn" type="button" disabled={busy} onClick={biometric} style={{ width: "100%" }}>Sign in with Face ID or fingerprint</button>
            <div className="au-or"><span>or</span></div>
            <form onSubmit={onSubmit}>
              <label className="f" htmlFor="email">Email</label>
              <input id="email" name="email" type="email" required autoComplete="email webauthn" />
              <div className="au-actions"><button className="btn ghost" disabled={busy}>Email me a sign-in link</button></div>
            </form>
            <p className="note" style={{ marginTop: 14, textAlign: "center" }}>Access is by invitation.</p>
          </>
        )}
      </div>
    </div>
  );
}
