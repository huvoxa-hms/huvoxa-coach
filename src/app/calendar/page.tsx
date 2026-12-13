import Link from "next/link";
import { and, eq, gte, lt, isNull } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees, sessions } from "@/lib/db/schema";

export const metadata = { title: "Calendar" };
const STATUS_LABEL: Record<string, string> = { planned: "Booked", briefed: "Prepared", notes_only: "Notes only", awaiting_approval: "Awaiting approval", analysed: "Done", closed: "Closed", consented: "Ready to record" };
export const dynamic = "force-dynamic";

const TZ = "Asia/Dubai";
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); // YYYY-MM-DD
const timeOf = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

/** All of the coach's booked sessions in one month, plus the next ones as an agenda. */
export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const { actor, name } = await requireCoach();
  const now = new Date();
  const src = /^\d{4}-\d{2}$/.test(m ?? "") ? m! : dayKey(now).slice(0, 7);
  const yy = Number(src.slice(0, 4)), mm = Number(src.slice(5, 7));
  const first = new Date(Date.UTC(yy, mm - 1, 1)), next = new Date(Date.UTC(yy, mm, 1)), prev = new Date(Date.UTC(yy, mm - 2, 1));
  const ym = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const db = getDb();
  const rows = await db.select({ id: sessions.id, at: sessions.scheduledAt, number: sessions.number, status: sessions.status, place: sessions.place, mins: sessions.durationMinutes, coacheeId: sessions.coacheeId }).from(sessions)
    .where(and(eq(sessions.coachId, actor.userId), gte(sessions.scheduledAt, new Date(first.getTime() - 86_400_000)), lt(sessions.scheduledAt, new Date(next.getTime() + 86_400_000))));
  const people = await db.select({ id: coachees.id, label: coachees.label }).from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt)));
  const who = new Map(people.map((p) => [p.id, p.label]));
  const items = rows.filter((r) => r.at).map((r) => ({ ...r, at: r.at as Date })).sort((a, b) => +a.at - +b.at);
  const byDay = new Map<string, typeof items>();
  for (const it of items) { const k = dayKey(it.at); byDay.set(k, [...(byDay.get(k) ?? []), it]); }
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const days = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const today = dayKey(now);
  const month = first.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const inMonth = items.filter((i) => dayKey(i.at).startsWith(ym(first)));
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">My practice</span><h1>Calendar</h1>
        <p className="lead">Every session you have booked, all coachees in one place. Times are Dubai time.</p></div>
      <div className="cal-head">
        <Link className="btn ghost" href={`/calendar?m=${ym(prev)}`} aria-label="Previous month">‹</Link>
        <h2>{month}</h2>
        <Link className="btn ghost" href={`/calendar?m=${ym(next)}`} aria-label="Next month">›</Link>
        <Link className="btn ghost" href="/calendar" style={{ marginInlineStart: "auto" }}>Today</Link>
      </div>
      <div className="cal-grid" role="grid">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="cal-dow">{d}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={i} className="cal-cell off" />;
          const key = `${ym(first)}-${String(d).padStart(2, "0")}`;
          const list = byDay.get(key) ?? [];
          return (
            <div key={i} className={`cal-cell${key === today ? " today" : ""}${list.length ? " has" : ""}`}>
              <span className="cal-n">{d}</span>
              {list.slice(0, 2).map((s) => <Link key={s.id} href={`/sessions/${s.id}`} className={`cal-ev ${s.status}`}><b>{timeOf(s.at)}</b> {who.get(s.coacheeId) ?? "Coachee"}</Link>)}
              {list.length > 2 ? <span className="cal-more">+{list.length - 2} more</span> : null}
            </div>
          );
        })}
      </div>
      <div className="panel" style={{ marginTop: 18 }}>
        <h2>{inMonth.length ? `${inMonth.length} session${inMonth.length === 1 ? "" : "s"} in ${month}` : `Nothing booked in ${month}`}</h2>
        {inMonth.length === 0 ? <p className="note">Book a session from a coachee&apos;s Sessions tab. It shows up here.</p> : (
          <div className="cal-agenda">{inMonth.map((s) => (
            <Link key={s.id} href={`/sessions/${s.id}`} className="cal-row">
              <span className="cal-date"><b>{s.at.toLocaleDateString("en-GB", { day: "numeric", timeZone: TZ })}</b><small>{s.at.toLocaleDateString("en-GB", { weekday: "short", timeZone: TZ })}</small></span>
              <span className="cal-who"><b>{who.get(s.coacheeId) ?? "Coachee"}</b><small>Session {s.number} · {timeOf(s.at)} · {s.mins} min{s.place ? ` · ${s.place}` : ""}</small></span>
              <span className={`pill ${s.status}`}>{STATUS_LABEL[s.status] ?? s.status.replace(/_/g, " ")}</span>
            </Link>))}</div>
        )}
      </div>
    </Shell>
  );
}
