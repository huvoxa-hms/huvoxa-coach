import { betterAuth } from "better-auth";
import { passkey } from "@better-auth/passkey";
import { magicLink } from "better-auth/plugins/magic-link";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, schema, type Db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { hasCoachInvite } from "@/lib/admin/admin";
import { hasLiveSupervisorInvite } from "@/lib/phase2/supervision";
import { isDemoEmail } from "@/lib/demo/access";

/**
 * Sign-in. Phase one is for your own use, so sign-up is closed unless the email is on SIGNUP_ALLOWLIST
 * (comma separated). Leave it empty to close sign-up completely. Passwords need 12 characters or more.
 */
const allow = () => (process.env.SIGNUP_ALLOWLIST ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const emailConfigured = () => !!process.env.RESEND_API_KEY;

let instance: ReturnType<typeof createAuth> | undefined;

export function createAuth(db: Db) {
  return betterAuth({
    baseURL: process.env.APP_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db as never, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: emailConfigured(),
      sendResetPassword: async ({ user, url }) => {
        await sendEmail({ to: user.email, subject: "Reset your Huvoxa Coach password", text: `Reset your password: ${url}\n\nIf you did not ask for this, ignore this email.` });
      },
    },
    emailVerification: {
      sendOnSignUp: emailConfigured(),
      sendVerificationEmail: async ({ user, url }) => {
        await sendEmail({ to: user.email, subject: "Confirm your email for Huvoxa Coach", text: `Confirm your email: ${url}` });
      },
    },
    session: { expiresIn: 60 * 60 * 12, updateAge: 60 * 30 }, // 12 hours, as the data is sensitive
    advanced: { useSecureCookies: process.env.NODE_ENV === "production" },
    databaseHooks: {
      user: {
        create: {
          before: async (u) => {
            if (!isDemoEmail(u.email) && !allow().includes(u.email.toLowerCase()) && !(await hasCoachInvite(db, u.email)) && !(await hasLiveSupervisorInvite(db, u.email))) throw new Error("Sign-up is by invitation only");
            return { data: u };
          },
        },
      },
    },
    plugins: [magicLink({ expiresIn: 60 * 10, sendMagicLink: async ({ email, url }) => {
      await sendEmail({ to: email, subject: "Your Huvoxa Coach sign-in link", text: `Tap to sign in to Huvoxa Coach:\n\n${url}\n\nThe link works once and expires in 10 minutes. If you did not ask for it, ignore this email.` });
    } }), passkey({ rpID: new URL(process.env.APP_URL ?? "http://localhost:3000").hostname, rpName: "Huvoxa Coach", origin: process.env.APP_URL ?? "http://localhost:3000" }), nextCookies()],
  });
}

export function getAuth() {
  return (instance ??= createAuth(getDb()));
}
