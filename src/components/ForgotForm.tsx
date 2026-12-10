"use client";
import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";

/** Two steps: ask for an email link, then choose a new password from that link. The reply never says whether the email exists. */
export default function ForgotForm({ mode, token, linkError }: { mode: "request" | "reset"; token?: string; linkError?: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(linkError || (mode === "reset" && !token) ? "This reset link is not valid or has expired. Ask for a new one." : null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(null); setMsg(null);
    const f = new FormData(e.currentTarget);
    if (mode === "request") {
      await authClient.requestPasswordReset({ email: String(f.get("email")), redirectTo: "/reset-password" });
      setMsg("If that email has an account, a reset link is on its way. It is valid for one hour.");
    } else {
      const res = await authClient.resetPassword({ newPassword: String(f.get("password")), token: token! });
      if (res.error) setErr(res.error.message ?? "That did not work. Ask for a new link.");
      else { setMsg("Password changed. You can sign in now."); }
    }
    setBusy(false);
  }

  return (
    <div className="wrap" style={{ maxWidth: 420 }}>
      <div className="panel">
        <h1>{mode === "request" ? "Reset your password" : "Choose a new password"}</h1>
        <p className="lead">{mode === "request" ? "Enter your email and we will send a link." : "At least 12 characters."}</p>
        {err ? <div className="alert bad" role="alert">{err}</div> : null}
        {msg ? <div className="alert" role="status" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>{msg}</div> : null}
        {msg && mode === "reset" ? <Link className="btn" href="/login">Sign in</Link> : (
          <form onSubmit={onSubmit}>
            {mode === "request" ? (<><label className="f" htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="email" /></>)
              : (<><label className="f" htmlFor="password">New password</label><input id="password" name="password" type="password" required minLength={12} autoComplete="new-password" /></>)}
            <div className="row" style={{ marginTop: 16 }}><button className="btn" disabled={busy || (mode === "reset" && !token)}>{mode === "request" ? "Send the link" : "Save password"}</button><Link href="/login">Back to sign in</Link></div>
          </form>
        )}
      </div>
    </div>
  );
}
