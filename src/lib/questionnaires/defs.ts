/**
 * Starter questionnaires. All wording is original to Huvoxa Coach. They are reflection tools that help a coach open a
 * conversation, not validated psychometric instruments: they have no norms, no reliability study and no clinical use.
 * Scores are therefore shown as "lower / middle / higher" for this person, never compared with other people, and never
 * labelled as a type. A coach who wants a validated instrument uses the assessment library (Hogan, and others) instead.
 * Interpretation text is deliberately short and phrased as questions to explore (spec s7: no invented meaning).
 */

export type LikertItem = { id: string; text: string; scale: string; reverse?: boolean };
export type Domain = { id: string; name: string; starterHigh: string; starterLow: string };
export type OpenQuestion = { id: string; text: string; hint?: string };

type Base = { id: string; name: string; short: string; minutes: number; purpose: string; caveat: string };
export type LikertQuestionnaire = Base & {
  kind: "likert";
  scales: { id: string; name: string; high: string; low: string; starterHigh: string; starterLow: string }[];
  items: LikertItem[];
  open?: OpenQuestion[];
};
export type NeedsQuestionnaire = Base & {
  kind: "needs";
  domains: Domain[];
  readiness: LikertItem[];
  open: OpenQuestion[];
};
export type WheelQuestionnaire = Base & { kind: "wheel"; areas: { id: string; name: string }[]; open: OpenQuestion[] };
export type Questionnaire = LikertQuestionnaire | NeedsQuestionnaire | WheelQuestionnaire;

export const LIKERT_LABELS = ["Strongly disagree", "Disagree", "Neither", "Agree", "Strongly agree"] as const;

const CAVEAT = "A starting point for conversation. It is not a validated test, has no norms, and says nothing about ability or fitness.";

export const NEEDS_ANALYSIS: NeedsQuestionnaire = {
  id: "needs-analysis",
  kind: "needs",
  name: "Needs analysis",
  short: "Where might coaching help?",
  minutes: 12,
  purpose: "Before the first session, and again every few months. The coachee rates how important each area is and how satisfied they are with it now. The gap, not the score, shows where growth may be needed.",
  caveat: CAVEAT,
  domains: [
    { id: "direction", name: "Clarity of direction", starterHigh: "You value clear direction and are mostly satisfied. What keeps it clear?", starterLow: "Direction matters to you and feels unclear. What would clearer look like?" },
    { id: "presence", name: "Leadership presence", starterHigh: "Presence matters to you and feels strong. Where does it show up best?", starterLow: "You want more presence than you feel you have. When have you felt it?" },
    { id: "influence", name: "Communication and influence", starterHigh: "Communication is working. What are you doing that others could learn from?", starterLow: "You want to be heard more. Who is hardest to reach, and why?" },
    { id: "trust", name: "Relationships and trust", starterHigh: "Trust is strong. Who helped build it?", starterLow: "Trust matters and feels thin. Which relationship would you start with?" },
    { id: "ownership", name: "Delegation and ownership", starterHigh: "Others own their work. What made that possible?", starterLow: "Letting go is harder than you want. What do you protect when you step in?" },
    { id: "decisions", name: "Decision-making", starterHigh: "You are comfortable deciding. How do you know when you have enough?", starterLow: "Decisions feel heavy. What makes the next one hard?" },
    { id: "energy", name: "Energy and wellbeing", starterHigh: "You are holding your energy. What protects it?", starterLow: "Energy matters and is low. What drains it most? (Coaching, not treatment: refer if this sounds clinical.)" },
    { id: "balance", name: "Work and life balance", starterHigh: "Balance is working. What boundaries help?", starterLow: "Balance matters and is not there. What is one thing that would change this week?" },
    { id: "career", name: "Career direction", starterHigh: "Your path feels right. What would make it even better?", starterLow: "You are unsure where you are heading. What would you want if nothing were in the way?" },
    { id: "learning", name: "Learning and growth", starterHigh: "You are learning. What has been most useful lately?", starterLow: "You want to grow faster. What has stopped you learning here?" },
  ],
  readiness: [
    { id: "r1", scale: "readiness", text: "I am ready to try something different, even if it feels uncomfortable." },
    { id: "r2", scale: "readiness", text: "I believe I can change the things I have chosen to work on." },
    { id: "r3", scale: "readiness", text: "I have time in my week to put into this." },
    { id: "r4", scale: "readiness", text: "People around me would support a change in how I work." },
    { id: "r5", scale: "readiness", text: "I would rather stay as I am than risk getting it wrong.", reverse: true },
  ],
  open: [
    { id: "why", text: "What brings you to coaching now?" },
    { id: "success", text: "If this went really well, what would be different in six months?" },
    { id: "tried", text: "What have you already tried?" },
    { id: "obstacle", text: "What is the biggest thing in the way?" },
    { id: "support", text: "Who supports you at work and at home, and who does not?" },
    { id: "goal3", text: "What do you want to have changed in three months?" },
    { id: "goal12", text: "And in twelve months?" },
    { id: "previous", text: "Have you worked with a coach before? What helped, and what did not?" },
    { id: "value", text: "How will you know coaching is giving you value?" },
    { id: "other", text: "Is there anything your coach should know before you meet?", hint: "Optional" },
  ],
};

export const WORKING_STYLE: LikertQuestionnaire = {
  id: "working-style",
  kind: "likert",
  name: "Working style starter",
  short: "How do you tend to work?",
  minutes: 6,
  purpose: "Five everyday tendencies at work. Useful in the first sessions to talk about how the coachee works and how that fits the goal.",
  caveat: CAVEAT,
  scales: [
    { id: "structure", name: "Structure and detail", high: "Plans, checks, likes things in order", low: "Flexible, comfortable with loose ends", starterHigh: "Your answers lean toward order and care. When does that help, and when does it cost you?", starterLow: "Your answers lean toward flexibility. Where would a little more structure help?" },
    { id: "pace", name: "Pace and urgency", high: "Moves fast, wants quick results", low: "Takes time, prefers to think it through", starterHigh: "You lean toward speed. What gets missed when things move quickly?", starterLow: "You lean toward taking your time. When has waiting cost you something?" },
    { id: "people", name: "People focus", high: "Draws energy from working with others", low: "Prefers working alone or in small groups", starterHigh: "You lean toward people. How do you recharge when you cannot be around them?", starterLow: "You lean toward working alone. What do you gain and lose by that?" },
    { id: "openness", name: "Openness to change", high: "Curious, likes new approaches", low: "Prefers what has been proven", starterHigh: "You lean toward the new. What do you let go of too soon?", starterLow: "You lean toward the proven. What would you try if the risk were small?" },
    { id: "composure", name: "Composure under pressure", high: "Stays steady when stakes are high", low: "Feels pressure strongly", starterHigh: "You describe staying steady. How can others tell when you are under strain?", starterLow: "You describe feeling pressure strongly. What helps, even a little?" },
  ],
  items: [
    { id: "s1", scale: "structure", text: "I like to plan my work before I start." },
    { id: "s2", scale: "structure", text: "I double-check my work before I hand it on." },
    { id: "s3", scale: "structure", text: "I am comfortable starting without a clear plan.", reverse: true },
    { id: "s4", scale: "structure", text: "Untidy details bother me until they are sorted." },
    { id: "p1", scale: "pace", text: "I would rather decide quickly and adjust than wait for certainty." },
    { id: "p2", scale: "pace", text: "I get impatient when things move slowly." },
    { id: "p3", scale: "pace", text: "I like to take my time before I commit.", reverse: true },
    { id: "p4", scale: "pace", text: "I feel best when there is a lot to do and a tight deadline." },
    { id: "o1", scale: "people", text: "I think best when I talk things through with others." },
    { id: "o2", scale: "people", text: "A day of meetings leaves me with more energy, not less." },
    { id: "o3", scale: "people", text: "I do my best work alone.", reverse: true },
    { id: "o4", scale: "people", text: "I make a point of getting to know the people I work with." },
    { id: "c1", scale: "openness", text: "I enjoy trying new ways of doing familiar things." },
    { id: "c2", scale: "openness", text: "I am quick to see what could be improved." },
    { id: "c3", scale: "openness", text: "If something works, I see no reason to change it.", reverse: true },
    { id: "c4", scale: "openness", text: "Unfamiliar situations interest me more than they worry me." },
    { id: "m1", scale: "composure", text: "I stay calm when something goes wrong at work." },
    { id: "m2", scale: "composure", text: "Criticism rarely stays with me for long." },
    { id: "m3", scale: "composure", text: "When the pressure is on, I find it hard to think clearly.", reverse: true },
    { id: "m4", scale: "composure", text: "I can switch off from work in the evening." },
  ],
};

export const CHANGE_READINESS: LikertQuestionnaire = {
  id: "change-readiness",
  kind: "likert",
  name: "Readiness for change",
  short: "How ready am I to change something?",
  minutes: 4,
  purpose: "Four things that help or hinder change: wanting it, believing in it, having room for it and having support. Helps a coach decide where to start.",
  caveat: CAVEAT,
  scales: [
    { id: "motivation", name: "Wanting it", high: "Strong reason to change", low: "Reason is weak or someone else's", starterHigh: "The reason is yours and strong. What is it?", starterLow: "The reason may not feel like yours yet. Whose reason is it?" },
    { id: "confidence", name: "Believing I can", high: "Confident the change is possible", low: "Doubts it is possible", starterHigh: "You believe you can. What is that belief based on?", starterLow: "You are unsure it is possible. When have you changed something before?" },
    { id: "room", name: "Having room", high: "Time and energy available", low: "Stretched thin", starterHigh: "There is room. What will you protect to keep it?", starterLow: "There is little room. What could you set down to make some?" },
    { id: "support", name: "Having support", high: "People around who would help", low: "Little support", starterHigh: "You have support. Who, and what would you ask of them?", starterLow: "Support is thin. Who could be asked first?" },
  ],
  items: [
    { id: "m1", scale: "motivation", text: "I can say clearly why this change matters to me." },
    { id: "m2", scale: "motivation", text: "I am working on this mainly because someone else wants me to.", reverse: true },
    { id: "f1", scale: "confidence", text: "I believe I can make this change." },
    { id: "f2", scale: "confidence", text: "I have changed something like this before." },
    { id: "r1", scale: "room", text: "I have time each week to work on this." },
    { id: "r2", scale: "room", text: "My workload leaves me too tired to try new things.", reverse: true },
    { id: "u1", scale: "support", text: "Someone I trust would help me if I asked." },
    { id: "u2", scale: "support", text: "The people I work with would notice and welcome a change in me." },
  ],
};

export const ENERGY_CHECK: LikertQuestionnaire = {
  id: "energy-check",
  kind: "likert",
  name: "Energy and stretch check",
  short: "How am I carrying the load?",
  minutes: 3,
  purpose: "A short check on energy and strain at work, so the coach knows how much to ask of the coachee. It is not a wellbeing or mental health screen.",
  caveat: "Coaching, not treatment. This is not a screen for any health condition. If answers or the conversation suggest the coachee is struggling beyond work strain, follow your duty of care and referral steps.",
  scales: [
    { id: "energy", name: "Energy", high: "Usually has energy left", low: "Usually runs low", starterHigh: "You describe having energy. What gives you the most of it?", starterLow: "You describe running low. What is taking the most from you right now?" },
    { id: "stretch", name: "Stretch", high: "Feels stretched", low: "Feels comfortably loaded", starterHigh: "You feel stretched. What is one thing that is optional?", starterLow: "You feel comfortably loaded. Is there room for a bigger challenge?" },
  ],
  items: [
    { id: "e1", scale: "energy", text: "I usually finish my working day with some energy left." },
    { id: "e2", scale: "energy", text: "I wake up ready for the day most mornings." },
    { id: "e3", scale: "energy", text: "I have been feeling drained for most of this month.", reverse: true },
    { id: "t1", scale: "stretch", text: "I have more to do than I can do well." },
    { id: "t2", scale: "stretch", text: "I often work through breaks or in the evenings to keep up." },
    { id: "t3", scale: "stretch", text: "I feel on top of my workload.", reverse: true },
  ],
  open: [{ id: "load", text: "What is the one thing that would lighten the load most?", hint: "Optional" }],
};

export const PRE_SESSION: LikertQuestionnaire = {
  id: "pre-session",
  kind: "likert",
  name: "Before-session check-in",
  short: "How am I arriving?",
  minutes: 2,
  purpose: "Sent before each session. Shows how the coachee is arriving and what they want from the time.",
  caveat: CAVEAT,
  scales: [
    { id: "energy", name: "Energy today", high: "Good energy", low: "Low energy", starterHigh: "You arrive with energy. What do you want to use it on?", starterLow: "You arrive low on energy. How should we use the time?" },
    { id: "progress", name: "Progress since last time", high: "Moved forward", low: "Stuck or slipped", starterHigh: "You feel you have moved. What made the difference?", starterLow: "You feel stuck. What got in the way?" },
  ],
  items: [
    { id: "a1", scale: "energy", text: "I arrive today with energy for this conversation." },
    { id: "a2", scale: "energy", text: "I feel rushed or pulled in other directions right now.", reverse: true },
    { id: "b1", scale: "progress", text: "I have done something since our last session that I said I would." },
    { id: "b2", scale: "progress", text: "I feel I have moved forward on what I am working on." },
  ],
  open: [{ id: "want", text: "What do you most want from today's session?" }, { id: "happened", text: "What has happened since we last met?", hint: "Optional" }],
};

export const POST_SESSION: LikertQuestionnaire = {
  id: "post-session",
  kind: "likert",
  name: "After-session reflection",
  short: "What did I take from it?",
  minutes: 2,
  purpose: "Sent after each session. Shows how useful the session was and how clear the next step is, so the coach can adjust.",
  caveat: CAVEAT,
  scales: [
    { id: "value", name: "Usefulness", high: "Very useful", low: "Not very useful", starterHigh: "The session was useful to you. What made it so?", starterLow: "The session was less useful. What would have made it better?" },
    { id: "clarity", name: "Clarity of next step", high: "Clear next step", low: "Unclear next step", starterHigh: "Your next step is clear. What could get in the way?", starterLow: "The next step is not clear yet. What would make it clearer?" },
  ],
  items: [
    { id: "v1", scale: "value", text: "I felt heard in today's session." },
    { id: "v2", scale: "value", text: "I saw something in a new way today." },
    { id: "n1", scale: "clarity", text: "I know what I will do before the next session." },
    { id: "n2", scale: "clarity", text: "I feel committed to doing it." },
  ],
  open: [{ id: "takeaway", text: "What is the main thing you are taking away?" }, { id: "better", text: "What would make the next session more useful?", hint: "Optional" }],
};

export const WHEEL_OF_LIFE: WheelQuestionnaire = {
  id: "wheel-of-life",
  kind: "wheel",
  name: "Wheel of life",
  short: "Which areas of life need attention?",
  minutes: 4,
  purpose: "A baseline picture across eight areas of life, repeated every few months. Shows balance and where to focus.",
  caveat: CAVEAT,
  areas: [
    { id: "career", name: "Career and work" }, { id: "money", name: "Money" }, { id: "health", name: "Health and fitness" }, { id: "relationships", name: "Close relationships" },
    { id: "family", name: "Family and friends" }, { id: "growth", name: "Personal growth" }, { id: "fun", name: "Fun and rest" }, { id: "purpose", name: "Purpose and meaning" },
  ],
  open: [{ id: "first", text: "If you could improve one area first, which would it be and why?" }],
};

export const QUESTIONNAIRES: Questionnaire[] = [NEEDS_ANALYSIS, WHEEL_OF_LIFE, WORKING_STYLE, CHANGE_READINESS, ENERGY_CHECK, PRE_SESSION, POST_SESSION];
export const getQuestionnaire = (id: string) => QUESTIONNAIRES.find((q) => q.id === id);
