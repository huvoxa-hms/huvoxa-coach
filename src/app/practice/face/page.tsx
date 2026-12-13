import Link from "next/link";
import Shell from "@/components/Shell";
import FaceDemo from "@/components/FaceDemo";
import { requireCoach } from "@/lib/auth/session";

export const metadata = { title: "Practice partner" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const { name } = await requireCoach();
  const live = !!process.env.OPENAI_API_KEY;
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">My practice</span><h1>Practice partner</h1>
        <p className="lead">The living dot cloud your coachees see when they rehearse a conversation by voice. Try it here. It only reacts to your microphone and your phone&apos;s own voice.</p></div>
      <div style={{ maxWidth: 420, margin: "0 auto" }}><FaceDemo /></div>
      <div className="panel" style={{ marginTop: 20 }}>
        <h2>Live voice</h2>
        <p>{live ? "The OpenAI key is set. You can offer a practice conversation from a coachee's Their app tab." : "Not switched on yet. Add OPENAI_API_KEY in Vercel (as a sensitive variable) to enable live voice conversations."}</p>
        <Link className="btn ghost" href="/practice">Back</Link>
      </div>
    </Shell>
  );
}
