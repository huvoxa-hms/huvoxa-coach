import type { ExpResults } from "@/lib/phase2/coachee-app";

/** Three results from the same check-ins, shown to the coachee and the coach: did it, who decided, the tracked number. */
export default function ResultsTiles({ r, title = "Your three results" }: { r: ExpResults; title?: string }) {
  if (!r.total) return null;
  const m = r.measure;
  const better = m ? m.latest < m.first : false;
  return (
    <div className="panel rt">
      <span className="eyebrow">{title}</span>
      <div className="rt-g">
        <div><b>{r.didIt}<small> of {r.total}</small></b><span>times the agreed action was tried</span></div>
        <div><b>{r.decided.asked ? <>{r.decided.byThem}<small> of {r.decided.asked}</small></> : "–"}</b><span>decisions made by them or together</span></div>
        <div className={m ? (better ? "up" : "") : ""}><b>{m ? <>{m.first}<small> → </small>{m.latest}</> : "–"}</b><span>{m ? m.label : "A number to track: ask your coach to set one"}</span></div>
      </div>
    </div>
  );
}
