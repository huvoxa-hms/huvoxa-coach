"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";

/** Add Face ID, fingerprint or a device PIN as a way to sign in. Each device adds its own passkey. */
export default function PasskeyPanel() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function add() {
    setBusy(true); setMsg("");
    const r = await authClient.passkey.addPasskey({ name: `${navigator.platform || "Device"} · ${new Date().toLocaleDateString("en-GB")}` });
    setMsg(r?.error ? (r.error.message ?? "Could not add a passkey on this device.") : "Done. Next time, choose Sign in with Face ID or fingerprint.");
    setBusy(false);
  }
  return (
    <div>
      <button className="btn" type="button" onClick={add} disabled={busy}>{busy ? "Waiting for your device…" : "Add Face ID, fingerprint or PIN on this device"}</button>
      {msg ? <p className="note" role="status" style={{ marginTop: 8 }}>{msg}</p> : null}
    </div>
  );
}
