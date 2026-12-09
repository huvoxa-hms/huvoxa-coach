import Link from "next/link";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { SUPERVISOR_AGREEMENT } from "@/lib/phase2/supervision";
import { acceptSupervisorAction } from "@/app/actions/phase2";

export const metadata = { title: "Supervisor invitation", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  if (!token) return <main className="wrap"><h1>Invitation not found</h1></main>;
  const s = await getAuth().api.getSession({ headers: await headers() });
  return (
    <main className="wrap" style={{ maxWidth: 640 }}>
      <p className="note">Huvoxa Coach</p>
      <h1>Supervisor invitation</h1>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {!s ? (
        <div className="panel"><p>Create an account or sign in with the email address the invitation was sent to. Then come back to this link.</p>
          <div className="row"><Link className="btn" href="/signup">Create account</Link><Link className="btn ghost" href="/login">Sign in</Link></div></div>
      ) : (
        <form action={acceptSupervisorAction.bind(null, token)} className="panel">
          <h2>Confidentiality statement</h2>
          <div style={{ whiteSpace: "pre-line" }}>{SUPERVISOR_AGREEMENT}</div>
          <label className="f"><input type="checkbox" name="agree" /> I agree.</label>
          <div className="row" style={{ marginTop: 12 }}><button className="btn">Accept invitation</button></div>
        </form>
      )}
    </main>
  );
}
