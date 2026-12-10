import Link from "next/link";

/** Frame for the public pages: light, airy, with its own navigation. Product visuals sit on dark "islands" (.isl). Not used inside the app. */
export default function MkShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mk mx">
      <header className="mk-nav">
        <div className="mk-w">
          <Link href="/" className="mk-brand">huvoxa<b>Coach</b></Link>
          <nav className="mk-links" aria-label="Main">
            <Link href="/for-coaches" className="hide-s">For coaches</Link>
            <Link href="/for-coachees" className="hide-s">For coachees</Link>
            <Link href="/library" className="hide-s">Library</Link>
            <Link href="/contact" className="hide-s">Contact</Link>
            <Link href="/login">Sign in</Link>
            <Link href="/contact?kind=coach_access" className="mk-cta">Request access</Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="mk-foot">
        <div className="mk-w">
          <span>© huvoxa Coach</span>
          <Link href="/for-coaches">For coaches</Link>
          <Link href="/for-coachees">For coachees</Link>
          <Link href="/library">Library</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/login">Sign in</Link>
        </div>
      </footer>
    </div>
  );
}
