import Link from "next/link";
import MkMenu from "./MkMenu";

/** Frame for the public pages: light, airy, with its own navigation. Product visuals sit on dark "islands" (.isl). Not used inside the app. */
export default function MkShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mk mx">
      <header className="mk-nav">
        <div className="mk-w">
          <Link href="/" className="mk-brand" aria-label="huvoxa Coach"><img src="/brand/huvoxa-logo.png" alt="huvoxa" /><b>Coach</b></Link>
          <MkMenu />
        </div>
      </header>
      {children}
      <footer className="mk-foot">
        <div className="mk-w">
          <span>© huvoxa Coach</span>
          <Link href="/for-coaches">For coaches</Link>
          <Link href="/for-coachees">For coachees</Link>
          <Link href="/results">Results</Link>
          <Link href="/library">Library</Link>
          <Link href="/demo">Try the demo</Link>
          <Link href="/contact">Contact us</Link>
          <Link href="/login">Sign in</Link>
        </div>
      </footer>
    </div>
  );
}
