import Link from "next/link";
import SignOut from "./SignOut";

export default function Shell({ children, name, supervisor }: { children: React.ReactNode; name?: string; supervisor?: boolean }) {
  return (
    <>
      <header className="top">
        <Link href={supervisor ? "/supervisor" : "/dashboard"} className="brand">Huvoxa Coach<small>Your voice, your coaching</small></Link>
        <nav className="nav" aria-label="Main">
          {supervisor ? null : <><Link href="/dashboard">Coachees</Link>
          <Link href="/library">Library</Link>
          <Link href="/supervision">Supervision</Link>
          <Link href="/settings">Settings</Link></>}
          {name ? <span className="note">{name}</span> : null}
          <SignOut />
        </nav>
      </header>
      <main className="wrap">{children}</main>
    </>
  );
}
