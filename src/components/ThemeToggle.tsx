"use client";
import { useEffect, useState } from "react";

type Mode = "auto" | "light" | "dark";

/** Applies the chosen theme to <html>. "auto" follows the device. The layout script applies it before first paint. */
function apply(m: Mode) {
  const dark = m === "dark" || (m === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export default function ThemeToggle() {
  const [mode, setMode] = useState<Mode>("auto");
  useEffect(() => {
    try { setMode((localStorage.getItem("hc-theme") as Mode) || "auto"); } catch { /* storage blocked: stay on auto */ }
  }, []);
  function pick(m: Mode) {
    setMode(m);
    try { localStorage.setItem("hc-theme", m); } catch { /* ignore */ }
    apply(m);
  }
  return (
    <div className="themetoggle" role="group" aria-label="Appearance">
      {(["auto", "light", "dark"] as Mode[]).map((m) => (
        <button key={m} type="button" aria-pressed={mode === m} onClick={() => pick(m)}>{m}</button>
      ))}
    </div>
  );
}
