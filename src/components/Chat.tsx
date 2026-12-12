"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export type ChatMessage = { id: string; from: "coach" | "coachee"; text: string; at: string; read: boolean };

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
function dayLabel(d: Date) {
  const now = new Date(), y = new Date(Date.now() - 86_400_000);
  if (dayKey(d) === dayKey(now)) return "Today";
  if (dayKey(d) === dayKey(y)) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

/**
 * A chat window in the style of a messaging app: day dividers, bubbles with a time and read ticks, the newest message
 * at the bottom, and a message bar that stays in view. Times are shown in the viewer's own time zone. The page
 * refreshes itself every few seconds while this window is open and visible, so a reply appears without reloading.
 */
export default function Chat({ messages, me, themName, action, placeholder }: {
  messages: ChatMessage[]; me: "coach" | "coachee"; themName: string; action: (f: FormData) => void | Promise<void>; placeholder?: string;
}) {
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); end.current?.scrollIntoView({ block: "end" }); }, [messages.length]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible" && !(box.current?.value ?? "").length) router.refresh(); }, 8000);
    return () => clearInterval(t);
  }, [router]);
  function grow() { const b = box.current; if (!b) return; b.style.height = "auto"; b.style.height = `${Math.min(b.scrollHeight, 140)}px`; }
  const rows: React.ReactNode[] = [];
  let last = "";
  for (const m of messages) {
    const d = new Date(m.at), k = ready ? dayKey(d) : m.at.slice(0, 10);
    if (k !== last) { last = k; rows.push(<div key={`d${m.id}`} className="wa-day"><span suppressHydrationWarning>{ready ? dayLabel(d) : m.at.slice(0, 10)}</span></div>); }
    const mine = m.from === me;
    rows.push(
      <div key={m.id} className={`wa-b ${mine ? "mine" : "theirs"}`}>
        <span className="wa-t">{m.text}</span>
        <small suppressHydrationWarning>{ready ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : ""}{mine ? <i className={`wa-tick${m.read ? " read" : ""}`} aria-label={m.read ? "Read" : "Sent"}>{m.read ? "Seen" : "Sent"}</i> : null}</small>
      </div>,
    );
  }
  return (
    <div className="wa">
      <div className="wa-head"><span className="wa-av" aria-hidden="true">{themName.trim().charAt(0).toUpperCase() || "?"}</span><div><b>{themName}</b><small>Messages are for between sessions, not emergencies</small></div></div>
      <div className="wa-body" aria-label="Conversation" role="log">
        {messages.length === 0 ? <p className="wa-empty">No messages yet. Say hello, or ask something small.</p> : rows}
        <div ref={end} />
      </div>
      <form ref={form} action={action} className="wa-bar">
        <textarea ref={box} name="text" rows={1} maxLength={2000} required placeholder={placeholder ?? "Write a message"} aria-label="Write a message" onInput={grow}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer:fine)").matches) { e.preventDefault(); if (box.current?.value.trim()) form.current?.requestSubmit(); } }} />
        <button className="wa-send" aria-label="Send">➤</button>
      </form>
    </div>
  );
}
