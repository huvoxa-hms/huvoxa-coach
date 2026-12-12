"use client";
import { usePathname } from "next/navigation";

/** The rarely used menu items, folded away on a laptop. It opens by itself when you are on one of them. */
export default function NavMore({ matches, children }: { matches: string[]; children: React.ReactNode }) {
  const p = usePathname() ?? "";
  const on = matches.some((m) => p === m || p.startsWith(m + "/"));
  return <details className="navmore" open={on}><summary>More</summary>{children}</details>;
}
