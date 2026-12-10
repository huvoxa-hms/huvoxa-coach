import { getActivity } from "@/lib/model/activities";
import type { Questionnaire } from "./defs";

/**
 * Plain-language guide to each questionnaire: what it measures, what the result looks like, how a coach uses it,
 * and where it shows up in the app. Written to answer the four questions a coach asks before sending one.
 */
export type Guide = { measures: string; looks: string; use: string; links: string; when: string };

export const GUIDES: Record<string, Guide> = {
  "needs-analysis": {
    when: "Before the first session, and again every few months.",
    measures: "How important each of nine leadership areas is to the coachee, and how satisfied they are with it today. Plus how ready they are to change.",
    looks: "A radar of importance against satisfaction, and a ranked list of gaps. The gap, not the score, is the finding.",
    use: "Open the first session with the largest gap. Ask the starter question shown with it. Agree the goal from what the coachee picks.",
    links: "Feeds the goal on the Plan tab, the AI review themes, and the resources the app finds for this coachee. Re-run it to show change over time.",
  },
  "wheel-of-life": {
    when: "Early on, to see the whole person, or when work seems to be crowding everything else out.",
    measures: "How satisfied the coachee is, from 1 to 10, with each area of their life: work, health, relationships and more.",
    looks: "A wheel. A lopsided wheel shows where life is out of balance. The three lowest areas are listed.",
    use: "Ask which low area matters most right now, and what one point higher would look like. Keep it to coaching, not treatment.",
    links: "Informs the goal on the Plan tab and the AI review. Re-run it later to show change.",
  },
  "working-style": {
    when: "Early on, when you want to adapt how you coach this person.",
    measures: "Five everyday working preferences: structure, pace, people focus, openness to change and composure under pressure.",
    looks: "Five bars showing lower, middle or higher for this person. Never compared with other people and never a type.",
    use: "Use it to shape the conversation: a fast, low-structure coachee needs a different pace of questions than a careful one.",
    links: "Shows in the Insights tab and informs which activities are suggested. It is not a validated test; use the assessment library for that.",
  },
  "change-readiness": {
    when: "When a change keeps being discussed but not done.",
    measures: "Four things that decide whether a change happens: wanting it, believing they can, having room, and having support.",
    looks: "Four bars. The lowest one is usually what is blocking progress.",
    use: "Work on the lowest bar before pushing for action. Low room means shrink the experiment; low support means involve other people.",
    links: "Shapes the experiments on the Progress tab and the activity suggestions below the result.",
  },
  "energy-check": {
    when: "When workload or tiredness comes up, or before asking for a big stretch.",
    measures: "How much energy the coachee has left and how stretched they feel at work. Not a wellbeing screen.",
    looks: "Two bars: energy and stretch.",
    use: "Low energy plus high stretch means ask for less, not more. If it sounds clinical rather than work-related, refer on.",
    links: "Feeds the 'what needs you' list and the AI review, and suggests the energy audit or boundary reset.",
  },
  "pre-session": {
    when: "Automatically before each session.",
    measures: "How the coachee is arriving and what they want from the time.",
    looks: "A few bars plus their own words.",
    use: "Read it five minutes before. It tells you whether to start with the person or the plan.",
    links: "Appears in the session briefing and the Insights tab.",
  },
  "post-session": {
    when: "Automatically after each session.",
    measures: "How useful the session was and how clear the next step is.",
    looks: "A few bars plus their own words.",
    use: "A low 'clear next step' score means open the next session by agreeing one. It is feedback on your coaching too.",
    links: "Appears in the Insights tab and your own growth view under Grow as a coach.",
  },
};

export const guideFor = (id: string): Guide | undefined => GUIDES[id];

type Band = "lower" | "middle" | "higher";
const DOMAIN_ACTIVITY: Record<string, string> = { direction: "values-compass", presence: "feedback-ask", influence: "stakeholder-map", trust: "difficult-conversation", ownership: "delegation-map", decisions: "decision-log", energy: "energy-audit", balance: "boundary-reset", career: "future-self" };
const SCALE_ACTIVITY: { scale: string; when: Band; activity: string; because: string }[] = [
  { scale: "structure", when: "lower", activity: "weekly-review", because: "Low structure: a weekly review adds a light routine." },
  { scale: "composure", when: "lower", activity: "energy-audit", because: "Pressure is costly: see what drains and restores energy." },
  { scale: "openness", when: "lower", activity: "stop-start-continue", because: "Change feels hard: start with one small stop, start, continue." },
  { scale: "people", when: "lower", activity: "stakeholder-map", because: "Low people focus: map who matters to the goal." },
  { scale: "motivation", when: "lower", activity: "values-compass", because: "Weak 'why': clarify what matters most." },
  { scale: "confidence", when: "lower", activity: "wins-journal", because: "Low belief: record small wins to build evidence." },
  { scale: "room", when: "lower", activity: "boundary-reset", because: "No room: protect time before adding anything." },
  { scale: "support", when: "lower", activity: "stakeholder-map", because: "Little support: identify who could help." },
  { scale: "energy", when: "lower", activity: "energy-audit", because: "Low energy: find the drains." },
  { scale: "stretch", when: "higher", activity: "boundary-reset", because: "Feels over-stretched: reset boundaries." },
];

type Scores = { scales: { id: string; band?: string }[]; priorities?: string[] };
/** Up to three activities that follow from a result, each with the reason. Rules only, no AI. */
export function suggestActivities(def: Questionnaire, s: Scores): { activityId: string; title: string; because: string }[] {
  const out: { activityId: string; title: string; because: string }[] = [];
  const add = (id: string, because: string) => { const a = getActivity(id); if (a && !out.some((o) => o.activityId === id)) out.push({ activityId: id, title: a.title, because }); };
  if (def.kind === "needs") for (const d of s.priorities ?? []) { const a = DOMAIN_ACTIVITY[d]; const name = def.domains.find((x) => x.id === d)?.name ?? d; if (a) add(a, `Biggest gaps include ${name}.`); }
  for (const r of SCALE_ACTIVITY) if (s.scales.some((x) => x.id === r.scale && x.band === r.when)) add(r.activity, r.because);
  return out.slice(0, 3);
}
