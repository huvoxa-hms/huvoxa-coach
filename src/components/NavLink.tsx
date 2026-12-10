"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** One menu entry. Highlights itself from the current address so every page does not have to say where it is. */
export default function NavLink({ href, match, badge, cls, children }: { href: string; match: string[]; badge?: number; cls?: string; children: React.ReactNode }) {
  const p = usePathname() ?? "";
  const on = match.some((m) => p === m || p.startsWith(m + "/"));
  return <Link href={href} className={`navlink${on ? " on" : ""}${cls ? " " + cls : ""}`} aria-current={on ? "page" : undefined}>{children}{badge ? <span className="dot">{badge}</span> : null}</Link>;
}
