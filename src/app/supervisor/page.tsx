import Link from "next/link";
import Shell from "@/components/Shell";
import { requireSupervisor } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { SHARE_ITEMS, sharesForSupervisor } from "@/lib/phase2/supervision";

export const metadata = { title: "Supervision" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const { actor, name } = await requireSupervisor();
  const shares = await sharesForSupervisor(getDb(), actor);
  return (
    <Shell name={name} supervisor>
      <h1>Shared with you</h1>
      <p className="lead">De-identified material that coaches chose to share. Keep it confidential. Access ends when the coach withdraws it.</p>
      {shares.length === 0 ? <div className="panel"><p>Nothing has been shared with you yet.</p></div> : (
        <div className="panel"><table className="t"><tbody>{shares.map((s) => (
          <tr key={s.id}><td><Link href={`/supervisor/shares/${s.id}`}>From {s.coachName}</Link></td><td className="note">{(s.items as string[]).map((i) => SHARE_ITEMS[i as keyof typeof SHARE_ITEMS] ?? i).join(", ")}</td><td className="note">{s.sharedAt.toLocaleDateString("en-GB")}</td></tr>
        ))}</tbody></table></div>
      )}
    </Shell>
  );
}
