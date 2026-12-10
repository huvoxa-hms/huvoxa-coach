import { getContacts, readUnsubscribeToken } from "@/lib/contacts/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

/** One click, no sign-in. Stops reminder emails to that address. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const id = readUnsubscribeToken(token);
  const ok = id ? await getContacts().unsubscribe(id) : false;
  return (
    <main className="wrap" style={{ maxWidth: 520 }}>
      <h1>{ok ? "You will not get reminder emails" : "This link is not valid"}</h1>
      <p className="lead">{ok ? "Your coach can still reach you through your coaching page." : "It may be incomplete. Copy the whole link from the email."}</p>
    </main>
  );
}
