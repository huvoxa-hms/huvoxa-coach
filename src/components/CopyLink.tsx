"use client";
import { useState } from "react";
export default function CopyLink({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn ghost" style={{ padding: "2px 10px" }} onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); } catch { /* ignore */ } }}>{done ? "Copied" : "Copy link"}</button>;
}
