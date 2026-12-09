import { completeOnboarding } from "@/app/actions/coachee";
import { requireUser } from "@/lib/auth/session";
import Shell from "@/components/Shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Registration" };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireUser();
  const { error } = await searchParams;
  return (
    <Shell name={user.name}>
      <div className="panel">
        <h1>Registration and confidentiality agreement</h1>
        <p className="lead">Huvoxa Coach protects coachees by design. Before you start, confirm the three statements below. This is recorded with the date and the version of the agreement.</p>
        {error ? <div className="alert bad" role="alert">{error}</div> : null}
        <form action={completeOnboarding}>
          <label className="f"><input type="checkbox" name="agreement" /> I will keep coachee information confidential. I will record a session only with the coachee&apos;s explicit consent, and I will use only the assessments I am licensed and accredited to use.</label>
          <label className="f"><input type="checkbox" name="ethics" /> I follow the ICF Code of Ethics and will keep coaching, consulting and therapy apart. This is a coaching tool, not a therapy tool.</label>
          <label className="f"><input type="checkbox" name="notSafety" /> I understand the app is not a safety monitor or a crisis service. It cannot see a risk in real time, and I remain responsible for my duty of care.</label>
          <label className="f"><input type="checkbox" name="hpcsa" /> I am registered with the HPCSA and will keep coaching and psychological practice apart.</label>
          <p className="note">The last box is optional.</p>
          <div className="row" style={{ marginTop: 16 }}><button className="btn">Accept and continue</button></div>
        </form>
      </div>
    </Shell>
  );
}
