import Shell from "@/components/Shell";
import { createCoachee } from "@/app/actions/coachee";
import { requireCoach } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add a coachee" };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { name } = await requireCoach();
  const { error } = await searchParams;
  return (
    <Shell name={name}>
      <div className="panel">
        <h1>Add a coachee</h1>
        <p className="lead">These details go into your encrypted vault. They are used only to replace identifying words before anything reaches the AI. The more you add, the better the protection.</p>
        {error ? <div className="alert bad" role="alert">{error}</div> : null}
        <form action={createCoachee}>
          <label className="f" htmlFor="name">Coachee&apos;s full name</label><input id="name" name="name" type="text" required />
          <label className="f" htmlFor="company">Company</label><input id="company" name="company" type="text" />
          <label className="f" htmlFor="sponsor">Sponsor (usually their manager)</label><input id="sponsor" name="sponsor" type="text" />
          <label className="f" htmlFor="team">Team members they may mention (comma separated)</label><input id="team" name="team" type="text" />
          <label className="f" htmlFor="place">City or location</label><input id="place" name="place" type="text" />
          <label className="f" htmlFor="role">Job title</label><input id="role" name="role" type="text" />
          <div className="row" style={{ marginTop: 16 }}><button className="btn">Add coachee</button></div>
        </form>
      </div>
    </Shell>
  );
}
