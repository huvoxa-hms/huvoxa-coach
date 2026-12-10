import Link from "next/link";

/** Frame for the public pages: always dark, with its own navigation. Not used inside the app. */
export default function MkShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mk" data-theme="dark">
      <header className="mk-nav">
        <div className="mk-w">
          <Link href="/" className="mk-brand">Huvoxa <b>Coach</b></Link>
          <nav className="mk-links" aria-label="Main">
            <Link href="/for-coaches" className="hide-s">For coaches</Link>
            <Link href="/library" className="hide-s">Library</Link>
            <Link href="/for-coachees" className="hide-s">For coachees</Link>
            <Link href="/login">Sign in</Link>
            <Link href="/contact?kind=coach_access" className="mk-cta">Request access</Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="mk-foot">
        <div className="mk-w">
          <span>© Huvoxa Coach · Your voice, your coaching.</span>
          <Link href="/for-coaches">For coaches</Link>
          <Link href="/library">Library</Link>
          <Link href="/for-coachees">For coachees</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/login">Sign in</Link>
        </div>
      </footer>
    </div>
  );
}
