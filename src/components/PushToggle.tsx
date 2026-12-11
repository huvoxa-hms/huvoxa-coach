"use client";
import { useEffect, useState } from "react";

const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };

/** Waits until the worker is running. navigator.serviceWorker.ready never finishes here because this page is not inside the worker's folder. */
async function active(reg: ServiceWorkerRegistration) {
  const w = reg.installing ?? reg.waiting ?? reg.active;
  if (!w || w.state === "activated") return;
  await new Promise<void>((res) => { const t = setTimeout(res, 8000); w.addEventListener("statechange", () => { if (w.state === "activated") { clearTimeout(t); res(); } }); });
}

/** Turns reminders on or off. The notification itself is a generic line, so nothing private shows on a lock screen. */
export default function PushToggle({ token, publicKey, bare = false }: { token: string; publicKey: string; bare?: boolean }) {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !publicKey) return;
    setSupported(true);
    navigator.serviceWorker.getRegistration(`/me/${token}/`).then((r) => r?.pushManager.getSubscription()).then((s) => setOn(!!s)).catch(() => undefined);
  }, [token, publicKey]);
  if (!supported) return null;
  async function enable() {
    setMsg(null);
    try {
      if ((await Notification.requestPermission()) !== "granted") { setMsg("Notifications are blocked in your browser settings."); return; }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: `/me/${token}/` });
      await active(reg);
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(publicKey) });
      const r = await fetch("/api/me/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, subscription: sub.toJSON() }) });
      if (!r.ok) throw new Error();
      setOn(true);
    } catch { setMsg("Could not turn reminders on. On iPhone, add this page to your home screen first."); }
  }
  async function disable() {
    try {
      const reg = await navigator.serviceWorker.getRegistration(`/me/${token}/`);
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await fetch("/api/me/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, endpoint: sub.endpoint }) }); await sub.unsubscribe(); }
      setOn(false);
    } catch { setMsg("Could not turn reminders off."); }
  }
  return (
    <div className={bare ? undefined : "panel"}>{bare ? null : <h2>Reminders</h2>}
      <p className="note">A short nudge when something is waiting for you, and when your coach writes to you. It never shows what your coaching is about.</p>
      {on ? <button className="btn ghost" type="button" onClick={disable}>Turn reminders off</button> : <button className="btn" type="button" onClick={enable}>Turn reminders on</button>}
      {msg ? <p className="note" role="status">{msg}</p> : null}
    </div>
  );
}
