import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { isDemoEmail } from "./access";

/** True when the signed-in user is the shared demo coach. */
export async function isDemoSession(): Promise<boolean> {
  const s = await getAuth().api.getSession({ headers: await headers() }).catch(() => null);
  return isDemoEmail(s?.user.email);
}

/**
 * Put at the top of any action that sends email, spends real money, changes the account or deletes data.
 * The demo account is shared and public, so it must never do these things.
 */
export async function blockDemo(): Promise<void> {
  if (await isDemoSession()) throw new Error("This is switched off in the demo. Ask us for your own account to use it.");
}
