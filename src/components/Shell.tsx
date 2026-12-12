import Link from "next/link";
import { headers } from "next/headers";
import { and, eq, isNull } from "drizzle-orm";
import SignOut from "./SignOut";
import NavLink from "./NavLink";
import ThemeToggle from "./ThemeToggle";
import { getAuth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin/admin";
import { getDb } from "@/lib/db";
import { orgsForEmail } from "@/lib/team/service";
import { isDemoEmail } from "@/lib/demo/access";
import { coachees, coachMessages, coachProfiles } from "@/lib/db/schema";

/**
 * The app frame. Menus are grouped by what the coach is doing, not by what the software stores:
 * Today (what needs me) · Coachees (the work) · Insights (what the data says) · Resources (what to share)
 * then My practice (growth, models, supervision) and Account (settings, credits, team).
 */
const I = {
  today: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></svg>,
  people: <svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" /><path d="M16 4.6a3.5 3.5 0 010 6.8M18.5 14.8c1.8.7 3 2.3 3.3 5.2" /></svg>,
  insights: <svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>,
  assess: <svg viewBox="0 0 24 24"><path d="M9 4h6M9 4a2 2 0 00-2 2v1h10V6a2 2 0 00-2-2M7 7H6a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V9a2 2 0 00-2-2h-1" /><path d="M8.5 14l2.2 2.2 4.3-4.6" /></svg>,
  resources: <svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z" /><path d="M4 20.5A2.5 2.5 0 006.5 23H20" /></svg>,
  practice: <svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" /></svg>,
  settings: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" /></svg>,
  team: <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>,
  msg: <svg viewBox="0 0 24 24"><path d="M4 5h16a1 1 0 011 1v10a1 1 0 01-1 1h-9l-5 4v-4H4a1 1 0 01-1-1V6a1 1 0 011-1z" /></svg>,
  rec: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" fill="currentColor" /></svg>,
  admin: <svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z" /></svg>,
};

export default async function Shell({ children, name, supervisor, active }: { children: React.ReactNode; name?: string; supervisor?: boolean; active?: string }) {
  const session = await getAuth().api.getSession({ headers: await headers() }).catch(() => null);
  const admin = !!session && isAdminEmail(session.user.email);
  const inTeam = !!session && (await orgsForEmail(getDb(), session.user.email).catch(() => [])).length > 0;
  // Unread messages from coachees, shown as a badge on Coachees.
  let unread = 0;
  if (session && !supervisor) {
    const rows = await getDb().select({ id: coachMessages.id }).from(coachMessages).innerJoin(coachees, eq(coachees.id, coachMessages.coacheeId))
      .where(and(eq(coachees.coachId, session.user.id), eq(coachMessages.sender, "coachee"), isNull(coachMessages.readAt))).catch(() => []);
    unread = rows.length;
  }
  // Credit balance, always visible top right: red under 10, orange under 30, green above.
  let credits: number | null = null;
  if (session && !supervisor) {
    const [pr] = await getDb().select({ b: coachProfiles.creditsBalance }).from(coachProfiles).where(eq(coachProfiles.userId, session.user.id)).limit(1).catch(() => []);
    credits = pr?.b ?? null;
  }
  const creditTone = credits === null ? "" : credits < 10 ? "red" : credits < 30 ? "orange" : "green";
  const creditPill = credits === null ? null : (
    <Link href="/billing" className={`credit-pill ${creditTone}`} title={credits < 10 ? "Running low. Buy credits so AI keeps working." : "Credits left for AI. Click to top up."}>
      <i aria-hidden="true" />{credits} credit{credits === 1 ? "" : "s"}{credits < 10 ? <b> · top up</b> : null}
    </Link>
  );
  const MATCH: Record<string, string[]> = {
    record: ["/record"], records: ["/records"], calendar: ["/calendar"], today: ["/dashboard"], coachees: ["/coachees", "/sessions"], messages: ["/messages"], insights: ["/insights"], feedback: ["/feedback"], billings: ["/billings"], assessments: ["/assessments"], resources: ["/resources"],
    practice: ["/practice", "/competencies", "/supervision", "/library", "/models", "/guide"], settings: ["/settings", "/billing"], install: ["/install"], team: ["/team"], admin: ["/admin"],
  };
  void active;
  const link = (href: string, label: string, icon: React.ReactNode, key: string, badge = 0, cls = "") => (
    <NavLink href={href} match={MATCH[key] ?? [href]} badge={badge} cls={cls}>{icon}<span>{label}</span></NavLink>
  );
  return (
    <div className="app">
      {supervisor ? null : <header className="mtop"><Link href="/dashboard" className="mtop-b"><img src="/brand/huvoxa-logo.png" alt="huvoxa" /><small>Coach</small></Link><Link href="/dashboard" className="home-btn" aria-label="Home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" /></svg><span>Home</span></Link>{creditPill}<Link href="/more" className="mtop-m" aria-label="Menu">Menu ☰</Link></header>}
      <aside className="side" aria-label="Main">
        <Link href={supervisor ? "/supervisor" : "/dashboard"} className="brand"><img src="/brand/huvoxa-logo.png" alt="huvoxa" /><small>Coach</small></Link>
        {supervisor ? null : (
          <>
            <Link href="/dashboard" className="home-btn side-home" aria-label="Home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" /></svg><span>Home</span></Link>
            <div className="navgroup">Your day</div>
            {link("/dashboard", "Today", I.today, "today")}
            {link("/coachees", "Coachees", I.people, "coachees")}
            {link("/messages", "Messages", I.msg, "messages", unread)}
            {link("/record", "Record", I.rec, "record", 0, "rec")}
            {link("/insights", "Insights", I.insights, "insights")}
            {link("/resources", "Resources", I.resources, "resources")}
            {link("/assessments", "Assessments", I.assess, "assessments", 0, "more")}
            <div className="navgroup">My practice</div>
            {link("/practice", "Grow as a coach", I.practice, "practice", 0, "more")}
            {link("/feedback", "Coachee feedback", I.insights, "feedback", 0, "more")}
            {link("/calendar", "Calendar", I.today, "calendar", 0, "more")}
            {link("/billings", "Billings", I.resources, "billings", 0, "more")}
            <div className="navgroup">Account</div>
            {link("/records", "Coachee records", I.rec, "records", 0, "more")}
            {link("/settings", "Settings", I.settings, "settings", 0, "more")}
            {link("/install", "Get the app", I.practice, "install", 0, "more")}
            {inTeam ? link("/team", "Team", I.team, "team", 0, "more") : null}
          </>
        )}
        {admin ? link("/admin", "Admin", I.admin, "admin", 0, "more") : null}
        <div className="who"><ThemeToggle />{name ? <div style={{ fontWeight: 600 }}>{name}</div> : null}<SignOut /></div>
      </aside>
      <main className="main">{session && isDemoEmail(session.user.email) ? <div className="demo-bar">Demo with invented data. Sending, payments and settings are switched off. It resets every night. <Link href="/contact?kind=coach_access">Get your own</Link></div> : null}{creditPill ? <div className="credit-bar">{creditPill}</div> : null}<div className="wrap">{children}</div></main>
    </div>
  );
}
