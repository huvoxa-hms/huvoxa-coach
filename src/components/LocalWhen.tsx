"use client";
import { useEffect, useState } from "react";

/** A short time label in the viewer's own timezone (time today, weekday this week, otherwise date). Server renders nothing to avoid a UTC flash. */
export default function LocalWhen({ iso }: { iso: string }) {
  const [t, setT] = useState("");
  useEffect(() => {
    const d = new Date(iso), now = new Date();
    setT(d.toDateString() === now.toDateString() ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
      : now.getTime() - d.getTime() < 6 * 86_400_000 ? d.toLocaleDateString(undefined, { weekday: "short" })
      : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }));
  }, [iso]);
  return <span suppressHydrationWarning>{t}</span>;
}
