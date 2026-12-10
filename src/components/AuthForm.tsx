"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email"));
    const password = String(f.get("password"));
    const res =
      mode === "login"
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({ email, password, name: String(f.get("name")) });
    setBusy(false);
    if (res.error) return setError(res.error.message ?? "Something went wrong");
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="au">
      <div className="au-card">
        <img src="/brand/huvoxa-logo.png" alt="huvoxa" className="au-logo" />
        <span className="au-sub">Coach</span>
        <h1>{mode === "login" ? "Sign in" : "Create your account"}</h1>
        <p className="lead">{mode === "login" ? "Welcome back." : "You have been invited. Set up your account."}</p>
        {error ? <div className="alert bad" role="alert">{error}</div> : null}
        <form onSubmit={onSubmit}>
          {mode === "signup" ? (<><label className="f" htmlFor="name">Name</label><input id="name" name="name" type="text" required autoComplete="name" /></>) : null}
          <label className="f" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" />
          <label className="f" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required minLength={12} autoComplete={mode === "login" ? "current-password" : "new-password"} />
          {mode === "signup" ? <p className="note">At least 12 characters. Sign-up is by invitation only.</p> : null}
          <div className="au-actions">
            <button className="btn" disabled={busy}>{mode === "login" ? "Sign in" : "Create account"}</button>{mode === "login" ? <button className="btn ghost" type="button" disabled={busy} onClick={async () => { setBusy(true); setError(null); const r = await authClient.signIn.passkey(); if (r?.error) { setError("Face ID or fingerprint sign-in did not work. Add it first in Settings once you are signed in, or use your password."); setBusy(false); } else window.location.href = "/dashboard"; }}>Sign in with Face ID or fingerprint</button> : null}
            {mode === "login" ? <><Link href="/forgot-password">Forgot password?</Link><Link href="/signup">Create an account</Link></>  : <Link href="/login">I already have an account</Link>}
          </div>
        </form>
      </div>
    </div>
  );
}
