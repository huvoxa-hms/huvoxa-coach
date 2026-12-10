import Link from "next/link";

/** Frame for the public pages: always dark, with its own navigation. Not used inside the app. */
export default function MkShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mk" data-theme="dark">
      <header className="mk-nav">
        <div className="mk-w">
          <Link href="/" className="mk-brand">Huvoxa <b>Coach</b></Link>
          <nav className="mk-links" aria-label="Main">
            <Link href="/#how" className="hide-s">How it works</Link>
            <Link href="/#practice" className="hide-s">Practice partner</Link>
            <Link href="/#compare" className="hide-s">Compare</Link>
            <Link href="/contact?kind=find_coach" className="hide-s">Find a coach</Link>
            <Link href="/login">Sign in</Link>
            <Link href="/contact?kind=coach_access" className="mk-cta">Request access</Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="mk-foot">
        <div className="mk-w">
          <span>© Huvoxa Coach · Your voice, your coaching.</span>
          <Link href="/contact">Contact</Link>
          <Link href="/login">Sign in</Link>
        </div>
      </footer>
    </div>
  );
}
