import Link from "next/link";
import { headers } from "next/headers";
import SignOut from "./SignOut";
import { getAuth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin/admin";
import { getDb } from "@/lib/db";
import { orgsForEmail } from "@/lib/team/service";

export default async function Shell({ children, name, supervisor }: { children: React.ReactNode; name?: string; supervisor?: boolean }) {
  const session = await getAuth().api.getSession({ headers: await headers() }).catch(() => null);
  const admin = !!session && isAdminEmail(session.user.email);
  const inTeam = !!session && (await orgsForEmail(getDb(), session.user.email).catch(() => [])).length > 0;
  return (
    <>
      <header className="top">
        <Link href={supervisor ? "/supervisor" : "/dashboard"} className="brand">Huvoxa Coach<small>Your voice, your coaching</small></Link>
        <nav className="nav" aria-label="Main">
          {supervisor ? null : <><Link href="/dashboard">Coachees</Link>
          <Link href="/library">Library</Link>
          <Link href="/guide">Guide</Link>
          <Link href="/competencies">Competencies</Link>
          {inTeam ? <Link href="/team">Team</Link> : null}
          <Link href="/supervision">Supervision</Link>
          <Link href="/settings">Settings</Link></>}
          {admin ? <Link href="/admin">Admin</Link> : null}
          {name ? <span className="note">{name}</span> : null}
          <SignOut />
        </nav>
      </header>
      <main className="wrap">{children}</main>
    </>
  );
}
