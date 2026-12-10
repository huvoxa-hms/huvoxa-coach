"use client";
import { useEffect, useState } from "react";
const LINES: [("them" | "me"), string][] = [
  ["them", "I read the plan twice. Honestly, why should I believe it will be different this time?"],
  ["me", "Fair question. The difference is that you will own the first two steps."],
  ["them", "And if my team pushes back?"],
  ["me", "Then we listen first, and I would like to hear what they are afraid of."],
  ["them", "Okay. That is the first thing you have said that sounds like a plan."],
];
/** A looping, typed-out sample of a practice conversation. Pure animation. */
export default function ChatDemo() {
  const [n, setN] = useState(1);
  useEffect(() => { const t = window.setInterval(() => setN((x) => (x >= LINES.length ? 1 : x + 1)), 2600); return () => window.clearInterval(t); }, []);
  return (
    <div className="mk-chat" aria-hidden="true">
      {LINES.slice(0, n).map(([w, t], i) => <div key={i} className={`m ${w}`}><small>{w === "me" ? "You" : "Sam"}</small>{t}</div>)}
    </div>
  );
}
