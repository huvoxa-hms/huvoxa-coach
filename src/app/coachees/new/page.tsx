import { COACHING_TYPES } from "@/lib/model/coaching-types";
import { JOB_LEVELS } from "@/lib/model/job-levels";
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
          <label className="f" htmlFor="level">Job level</label>
          <select id="level" name="level" defaultValue=""><option value="">Not set</option>{JOB_LEVELS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          <p className="note">The title and level make the examples in assessment results specific to their role.</p>
          <label className="f" htmlFor="type">What is this coaching about? (optional)</label>
          <select id="type" name="type" defaultValue=""><option value="">Not sure yet. Let the plan suggest it</option>{COACHING_TYPES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <p className="note">Next you will send your coachee a short needs analysis. The app then drafts the goal, the type of coaching and the model for you.</p>
          <div className="row" style={{ marginTop: 16 }}><button className="btn">Add coachee</button></div>
        </form>
      </div>
    </Shell>
  );
}
