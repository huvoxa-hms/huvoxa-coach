import Link from "next/link";
import Shell from "@/components/Shell";
import { requireAdmin } from "@/lib/auth/session";
import { runChecks } from "@/lib/admin/checks";

export const metadata = { title: "Connections check" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Administrators only. Opening the page runs the tests. Nothing secret is shown. */
export default async function Page() {
  const a = await requireAdmin();
  const checks = await runChecks();
  return (
    <Shell name={a.name}>
      <p className="note"><Link href="/admin">Admin</Link></p>
      <h1>Connections check</h1>
      <p className="lead">Tests each outside service with a harmless call. Reload the page to run it again.</p>
      <div className="panel"><table className="t"><tbody>
        {checks.map((c) => <tr key={c.name}><td>{c.name}</td><td><span className={`pill ${c.ok ? "ok" : "warn"}`}>{c.ok ? "OK" : "Problem"}</span></td><td className="note">{c.detail}</td></tr>)}
      </tbody></table></div>
    </Shell>
  );
}
