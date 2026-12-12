import Link from "next/link";
import Shell from "@/components/Shell";
import SignOut from "@/components/SignOut";
import ThemeToggle from "@/components/ThemeToggle";
import { headers } from "next/headers";
import { requireCoach } from "@/lib/auth/session";
import { getAuth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin/admin";
import { getDb } from "@/lib/db";
import { orgsForEmail } from "@/lib/team/service";

export const metadata = { title: "Menu" };
export const dynamic = "force-dynamic";

/** The rest of the menu on a phone: everything that is not one of the four main tabs. */
export default async function Page() {
  const { name } = await requireCoach();
  const s = await getAuth().api.getSession({ headers: await headers() }).catch(() => null);
  const admin = !!s && isAdminEmail(s.user.email);
  const team = !!s && (await orgsForEmail(getDb(), s.user.email).catch(() => [])).length > 0;
  const items: [string, string][] = [["/insights", "Insights"], ["/resources", "Resources"], ["/records", "Coachee records"], ["/assessments", "Assessment library"], ["/practice", "Grow as a coach"], ["/feedback", "Coachee feedback"], ["/billings", "Billings"], ["/library", "Library"], ["/settings", "Settings"], ["/install", "Get the app"]];
  if (team) items.push(["/team", "Team"]);
  if (admin) items.push(["/admin", "Admin"]);
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Menu</span><h1>More</h1></div>
      <div className="stack">
        {items.map(([h, l]) => <Link key={h} href={h} className="panel morelink">{l}<span aria-hidden="true">›</span></Link>)}
        <div className="panel row" style={{ justifyContent: "space-between" }}><ThemeToggle /><SignOut /></div>
      </div>
    </Shell>
  );
}
