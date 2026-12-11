"use client";
import { useEffect, useState } from "react";

const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };

/** Lets the coach get a short notice on this device when a coachee writes to them. The notice never says who or what. */
export default function CoachPushToggle({ publicKey }: { publicKey: string }) {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !publicKey) return;
    setSupported(true);
    navigator.serviceWorker.getRegistration("/").then((r) => r?.pushManager.getSubscription()).then((s) => setOn(!!s)).catch(() => undefined);
  }, [publicKey]);
  if (!supported) return <p className="note">Notifications are not available in this browser. On an iPhone, add Huvoxa Coach to your home screen first.</p>;
  async function enable() {
    setMsg(null);
    try {
      if ((await Notification.requestPermission()) !== "granted") { setMsg("Notifications are blocked in your browser settings."); return; }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(publicKey) });
      const r = await fetch("/api/coach/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON() }) });
      if (!r.ok) throw new Error();
      setOn(true);
    } catch { setMsg("Could not turn notifications on. On iPhone, add this app to your home screen first."); }
  }
  async function disable() {
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await fetch("/api/coach/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe(); }
      setOn(false);
    } catch { setMsg("Could not turn notifications off."); }
  }
  return (
    <div>
      {on ? <button className="btn ghost" type="button" onClick={disable}>Turn message notifications off</button> : <button className="btn" type="button" onClick={enable}>Turn message notifications on</button>}
      {msg ? <p className="note" role="status">{msg}</p> : null}
    </div>
  );
}
