import Shell from "@/components/Shell";
import InstallGuide from "@/components/InstallGuide";
import { requireCoach } from "@/lib/auth/session";

export const metadata = { title: "Get the app" };

export default async function Page() {
  const { name } = await requireCoach();
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Phone</span><h1>Put Huvoxa Coach on your phone</h1>
        <p className="lead">There is nothing to download from an app store. It is a web app: add it to your home screen and it opens like any other app.</p></div>
      <h2>For you</h2><InstallGuide who="coach" />
      <h2 style={{ marginTop: 24 }}>For your coachee</h2>
      <p className="note">Their app is private to them. They get it from the link or QR code you give them on the coachee&apos;s <b>Their app</b> tab, and add it to their home screen the same way.</p>
      <InstallGuide who="coachee" />
    </Shell>
  );
}
