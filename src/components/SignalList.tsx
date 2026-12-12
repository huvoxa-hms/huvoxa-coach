import { dismissSignalAction } from "@/app/actions/evidence";
import type { Ask, Recurring } from "@/lib/signals/service";

/** Questions and recurring signals, each with where it came from and a way to say "not relevant for this coachee". */
export function AskList({ coacheeId, asks, backTo, limit = 4 }: { coacheeId: string; asks: Ask[]; backTo: string; limit?: number }) {
  if (!asks.length) return <p className="note">Nothing specific from their data yet. Use the standard questions below.</p>;
  return (
    <ul className="clean sg">{asks.slice(0, limit).map((a) => (
      <li key={a.key}><span>{a.text}</span><small>From: {a.source}</small>
        <form action={dismissSignalAction.bind(null, coacheeId, a.key, backTo)}><button className="btn ghost sm" title="Remove for this coachee">Not relevant</button></form></li>
    ))}</ul>
  );
}

export function RecurringList({ coacheeId, items, backTo }: { coacheeId: string; items: Recurring[]; backTo: string }) {
  if (!items.length) return <p className="note">Nothing has repeated yet.</p>;
  return (
    <ul className="clean sg">{items.map((r) => (
      <li key={r.key}><span><b>{r.text}</b></span><small>Seen in: {r.sources.join(", ")}</small>
        <form action={dismissSignalAction.bind(null, coacheeId, r.key, backTo)}><button className="btn ghost sm" title="Remove for this coachee">Not relevant</button></form></li>
    ))}</ul>
  );
}
