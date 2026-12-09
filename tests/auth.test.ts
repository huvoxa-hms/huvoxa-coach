import { describe, expect, it, beforeAll } from "vitest";
import { createTestDb } from "./helpers";
import { createAuth } from "@/lib/auth";
import { account, session, user } from "@/lib/db/schema";

describe("sign-in (Better Auth on our schema)", () => {
  beforeAll(() => {
    process.env.SIGNUP_ALLOWLIST = "debri@example.test";
    process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-123";
    process.env.APP_URL = "http://localhost:3000";
    delete process.env.RESEND_API_KEY;
  });

  it("lets an invited email sign up and sign in, storing a hashed password", async () => {
    const db = await createTestDb();
    const auth = createAuth(db);
    const created = await auth.api.signUpEmail({ body: { email: "debri@example.test", password: "a-long-enough-password", name: "Debri" } });
    expect(created.user.email).toBe("debri@example.test");
    const [acc] = await db.select().from(account);
    expect(acc!.password).toBeTruthy();
    expect(acc!.password).not.toContain("a-long-enough-password");
    const signedIn = await auth.api.signInEmail({ body: { email: "debri@example.test", password: "a-long-enough-password" } });
    expect(signedIn.token).toBeTruthy();
    expect((await db.select().from(session)).length).toBeGreaterThan(0);
  });

  it("refuses sign-up for an email that is not invited", async () => {
    const db = await createTestDb();
    const auth = createAuth(db);
    await expect(auth.api.signUpEmail({ body: { email: "stranger@example.test", password: "a-long-enough-password", name: "X" } })).rejects.toThrow();
    expect(await db.select().from(user)).toHaveLength(0);
  });

  it("refuses a short password", async () => {
    const db = await createTestDb();
    const auth = createAuth(db);
    await expect(auth.api.signUpEmail({ body: { email: "debri@example.test", password: "short", name: "D" } })).rejects.toThrow();
  });

  it("refuses a wrong password", async () => {
    const db = await createTestDb();
    const auth = createAuth(db);
    await auth.api.signUpEmail({ body: { email: "debri@example.test", password: "a-long-enough-password", name: "D" } });
    await expect(auth.api.signInEmail({ body: { email: "debri@example.test", password: "not-the-password-0000" } })).rejects.toThrow();
  });
});
