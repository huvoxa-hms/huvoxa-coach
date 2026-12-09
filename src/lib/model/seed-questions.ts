import type { Layer } from "./layers";

export type SeedQuestion = { layer: Layer; checkpoint: string; text: string; intent: string };

/**
 * Starter question library. Seeded from the Participant Manual and Pocket Guide question tables, tagged by layer and
 * checkpoint. `intent` states what the question is for, so the debrief can judge whether it was asked by meaning
 * and not by exact words (spec s25). To be reviewed and extended by the coach.
 */
export const SEED_QUESTIONS: SeedQuestion[] = [
  { layer: "relationship", checkpoint: "chemistry call", text: "What would make this a good use of your time?", intent: "Surface the coachee's expectations and test fit." },
  { layer: "relationship", checkpoint: "three-way contracting", text: "What does your manager need to see for this to have been worth it?", intent: "Get the sponsor's success picture into the open." },
  { layer: "relationship", checkpoint: "three-way contracting", text: "What stays between us, and what gets shared with your sponsor?", intent: "Agree confidentiality and what progress is shared." },
  { layer: "relationship", checkpoint: "opening frame", text: "How would you like me to challenge you?", intent: "Agree permission to challenge." },
  { layer: "relationship", checkpoint: "alliance check", text: "What is working in how we are working together, and what is not?", intent: "Check the working alliance: goals, tasks and bond." },
  { layer: "insight", checkpoint: "drivers", text: "What do you most want from your work, even when it costs you?", intent: "Surface values and drivers." },
  { layer: "insight", checkpoint: "derailers", text: "When you are under pressure, what do you do that others notice before you do?", intent: "Surface derailing behaviour under stress." },
  { layer: "insight", checkpoint: "self-other gap", text: "How do you think your team would describe you on a bad week?", intent: "Open the gap between self-view and others' view." },
  { layer: "insight", checkpoint: "assessment review", text: "What in these results surprises you, and what does not?", intent: "Let the coachee interpret the data first." },
  { layer: "insight", checkpoint: "assessment review", text: "When did you last see this pattern show up at work?", intent: "Tie the data to a real moment." },
  { layer: "change", checkpoint: "stakes", text: "What happens if you do nothing different?", intent: "Make the cost of staying the same explicit." },
  { layer: "change", checkpoint: "visible change", text: "What would someone see you doing differently?", intent: "Turn the goal into observable behaviour." },
  { layer: "change", checkpoint: "visible change", text: "What would you see if the team owned this?", intent: "Describe the future state in observable terms." },
  { layer: "change", checkpoint: "link to drivers", text: "What does the old behaviour protect you from?", intent: "Link the behaviour to a driver or a fear." },
  { layer: "change", checkpoint: "pressure-test", text: "What would have to be true for this to work?", intent: "Test assumptions behind the plan." },
  { layer: "change", checkpoint: "pressure-test", text: "What could get in the way, and what will you do then?", intent: "Anticipate obstacles." },
  { layer: "change", checkpoint: "if-then plan", text: "If that happens, what will you do first?", intent: "Build an if-then plan with a trigger and an action." },
  { layer: "change", checkpoint: "if-then plan", text: "And if that does not work, what is your fallback?", intent: "Add a fallback to the plan." },
  { layer: "change", checkpoint: "experiment review", text: "What did you try, what happened, and what did you learn?", intent: "Review the last experiment on evidence." },
  { layer: "transfer", checkpoint: "sponsor check-in", text: "What has your manager noticed so far?", intent: "Bring in outside evidence of change." },
  { layer: "transfer", checkpoint: "feedforward", text: "What one suggestion would help you most next month?", intent: "Collect forward-looking suggestions." },
  { layer: "transfer", checkpoint: "relapse plan", text: "When will you be most tempted to slip back, and what will you do?", intent: "Plan for relapse." },
  { layer: "transfer", checkpoint: "closing evidence review", text: "What is different now, and how do you know?", intent: "Review the three kinds of evidence at close." },
];
