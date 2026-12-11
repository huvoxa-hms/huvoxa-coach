import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import Shell from "@/components/Shell";
import Chat from "@/components/Chat";
import Avatar from "@/components/Avatar";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachMessages, coachees } from "@/lib/db/schema";
import { getCipher } from "@/lib/security/crypto";
import { photoOf } from "@/lib/photo/service";
import { threadForCoach, unreadFromCoachees } from "@/lib/messages/service";
import { sendInboxMessageAction } from "@/app/actions/messages";

export const metadata = { title: "Messages" };
export const dynamic = "force-dynamic";

const short = (d: Date) => {
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; error?: string }> }) {
  const { c: sel, error } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb(), cipher = getCipher();
  const rows = await db.select().from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt)));
  // Last message of each conversation.
  const last = await db.selectDistinctOn([coachMessages.coacheeId], { cid: coachMessages.coacheeId, sender: coachMessages.sender, body: coachMessages.bodyEnc, at: coachMessages.createdAt })
    .from(coachMessages).where(eq(coachMessages.coachId, actor.userId)).orderBy(coachMessages.coacheeId, desc(coachMessages.createdAt));
  const lastBy = new Map<string, { sender: string; text: string; at: Date }>();
  for (const r of last) {
    let text = ""; try { text = cipher.decrypt(r.body); } catch { /* unreadable: show nothing */ }
    lastBy.set(r.cid, { sender: r.sender, text, at: r.at });
  }
  const unread = await unreadFromCoachees(db, actor.userId);
  const list = [...rows].sort((a, b) => (lastBy.get(b.id)?.at.getTime() ?? 0) - (lastBy.get(a.id)?.at.getTime() ?? 0) || a.label.localeCompare(b.label));
  const open = list.find((r) => r.id === sel) ?? null;
  const thread = open ? await threadForCoach(db, cipher, actor, open.id) : [];
  return (
    <Shell name={name}>
      <div className={`mg${open ? " has-open" : ""}`}>
        <aside className="mg-list" aria-label="Conversations">
          <div className="mg-top"><h1>Messages</h1></div>
          {error ? <div className="alert bad" role="alert">{error}</div> : null}
          {list.length === 0 ? <div className="empty"><i>✉</i><b>No coachees yet</b><span>Add a coachee to start a conversation.</span></div> : list.map((r) => {
            const l = lastBy.get(r.id), n = unread[r.id] ?? 0;
            return (
              <Link key={r.id} href={`/messages?c=${r.id}`} className={`mg-row${open?.id === r.id ? " on" : ""}${n ? " unread" : ""}`}>
                <Avatar photo={photoOf(cipher, r)} label={r.label} size={46} />
                <div className="mg-mid"><b>{r.label}</b><span>{l ? `${l.sender === "coach" ? "You: " : ""}${l.text}` : "No messages yet"}</span></div>
                <div className="mg-end">{l ? <small>{short(l.at)}</small> : null}{n ? <i>{n}</i> : null}</div>
              </Link>
            );
          })}
        </aside>
        <section className="mg-thread" aria-label="Conversation">
          {open ? (
            <>
              <div className="mg-bar"><Link href="/messages" className="mg-back" aria-label="All conversations">←</Link><b>{open.label}</b><Link href={`/coachees/${open.id}`} className="note">Open coachee</Link></div>
              <Chat me="coach" themName={open.label} messages={thread.map((m) => ({ id: m.id, from: m.from, text: m.text, at: new Date(m.at).toISOString(), read: m.read }))} action={sendInboxMessageAction.bind(null, open.id)} />
            </>
          ) : (
            <div className="empty mg-none"><i>✉</i><b>Pick a conversation</b><span>Messages from your coachees appear on the left.</span></div>
          )}
        </section>
      </div>
    </Shell>
  );
}
