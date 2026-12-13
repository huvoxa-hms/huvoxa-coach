"use client";
import Link from "next/link";
import { useState } from "react";

/** Public site navigation. Inline links on wide screens, a button that opens a full-width list on phones. */
export default function MkMenu() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button className="mk-burger" type="button" aria-expanded={open} aria-controls="mk-links" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((o) => !o)}><span /><span /><span /></button>
      <nav id="mk-links" className={`mk-links${open ? " open" : ""}`} aria-label="Main">
        <Link href="/" onClick={close}>Home</Link>
        <Link href="/for-coaches" onClick={close}>For coaches</Link>
        <Link href="/for-coachees" onClick={close}>For coachees</Link>
        <Link href="/results" onClick={close}>Results</Link>
        <Link href="/library" onClick={close}>Library</Link>
        <Link href="/contact" onClick={close}>Contact us</Link>
        <Link href="/login" onClick={close}>Sign in</Link>
        <Link href="/demo" className="mk-cta" onClick={close}>Try the demo</Link>
      </nav>
    </>
  );
}
