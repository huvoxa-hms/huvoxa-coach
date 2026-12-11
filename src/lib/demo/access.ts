/**
 * The two demo sign-ins. Safe to import anywhere, including the browser: no secrets and no database here.
 * coach@huvoxa.io opens the coach app, coachee@huvoxa.io opens the coachee app, both on invented data.
 */
export const DEMO_COACH_EMAIL = "coach@huvoxa.io";
export const DEMO_COACHEE_EMAIL = "coachee@huvoxa.io";
export const demoKind = (email: string | null | undefined): "coach" | "coachee" | null => {
  const e = (email ?? "").trim().toLowerCase();
  return e === DEMO_COACH_EMAIL ? "coach" : e === DEMO_COACHEE_EMAIL ? "coachee" : null;
};
export const isDemoEmail = (email: string | null | undefined) => demoKind(email) !== null;
