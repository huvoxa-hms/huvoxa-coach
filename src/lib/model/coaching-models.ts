import type { Layer } from "./layers";

/**
 * Coaching models (spec s20). The four-layer model stays the engine: layers drive the proposed focus and the debrief
 * coverage. Another model is a lens on top of it. Each stage is tied to the layer it mostly serves, so the briefing
 * can show the stage prompts that fit the session's current layer. A model with no stage for a layer says so.
 * Prompts are original wording, not publisher text.
 */
export type ModelStage = { id: string; label: string; layer: Layer; purpose: string; prompts: string[] };
export type CoachingModel = { id: string; name: string; summary: string; stages: ModelStage[] };

export const DEFAULT_MODEL = "huvoxa";

export const COACHING_MODELS: CoachingModel[] = [
  {
    id: "huvoxa",
    name: "Huvoxa four layers",
    summary: "Relationship, Insight, Change, Transfer. No extra lens.",
    stages: [],
  },
  {
    id: "grow",
    name: "GROW",
    summary: "Goal, Reality, Options, Will. A simple frame for a single conversation.",
    stages: [
      { id: "goal", label: "Goal", layer: "relationship", purpose: "Agree what this session is for.", prompts: ["What would make this session worth your time?", "What do you want to be different by the end of it?"] },
      { id: "reality", label: "Reality", layer: "insight", purpose: "See the situation as it is, including your own part in it.", prompts: ["What is actually happening right now?", "What have you tried, and what did it produce?", "Where do you see your own pattern in this?"] },
      { id: "options", label: "Options", layer: "change", purpose: "Widen the choices before picking one.", prompts: ["What else could you do?", "What would you do if you were sure it would work?"] },
      { id: "will", label: "Will", layer: "change", purpose: "Turn the choice into a commitment.", prompts: ["What will you do, and when?", "What could get in the way, and what will you do then?"] },
    ],
  },
  {
    id: "oskar",
    name: "OSKAR",
    summary: "Outcome, Scaling, Know-how, Affirm and Action, Review. Solution-focused.",
    stages: [
      { id: "outcome", label: "Outcome", layer: "relationship", purpose: "Describe the future that would be good enough.", prompts: ["What would you like to be happening instead?", "How will you know things have moved?"] },
      { id: "scaling", label: "Scaling", layer: "insight", purpose: "Locate today on a 0 to 10 scale.", prompts: ["Where are you today, 0 to 10?", "What puts you there and not lower?"] },
      { id: "know-how", label: "Know-how", layer: "insight", purpose: "Find strengths and exceptions already at work.", prompts: ["When has this gone better, and what was different?", "What do others see you do well here?"] },
      { id: "action", label: "Affirm and action", layer: "change", purpose: "Name the next small step.", prompts: ["What would one point higher look like?", "What is the smallest step you will take this week?"] },
      { id: "review", label: "Review", layer: "transfer", purpose: "Check what changed since last time.", prompts: ["What has moved since we last met?", "What did you do that helped?"] },
    ],
  },
  {
    id: "clear",
    name: "CLEAR",
    summary: "Contract, Listen, Explore, Action, Review. Puts the relationship and the review in the frame.",
    stages: [
      { id: "contract", label: "Contract", layer: "relationship", purpose: "Agree the focus, the roles and how you will work.", prompts: ["What do you want from me in this conversation?", "How will we handle it if it gets uncomfortable?"] },
      { id: "listen", label: "Listen", layer: "insight", purpose: "Let the coachee tell it, and listen for what sits under it.", prompts: ["Tell me more about what matters most here.", "What is the part you find hard to say?"] },
      { id: "explore", label: "Explore", layer: "insight", purpose: "Test assumptions and widen the view.", prompts: ["What are you assuming that you have not checked?", "How would someone who sees this differently put it?"] },
      { id: "action", label: "Action", layer: "change", purpose: "Choose and commit to an experiment.", prompts: ["What will you try?", "If that happens, what will you do?"] },
      { id: "review", label: "Review", layer: "transfer", purpose: "Look at what worked and carry it into daily work.", prompts: ["What did you learn from the last experiment?", "Where else will you use this?"] },
    ],
  },
  {
    id: "fuel",
    name: "FUEL",
    summary: "Frame, Understand, Explore, Lay out. Strong on framing the conversation.",
    stages: [
      { id: "frame", label: "Frame", layer: "relationship", purpose: "Set purpose, outcome and measure for the conversation.", prompts: ["What is the purpose of this conversation?", "What is the outcome you want from it?"] },
      { id: "understand", label: "Understand", layer: "insight", purpose: "Get to the current state and what drives it.", prompts: ["What is going on, and what sits behind it?", "What matters to you in this?"] },
      { id: "explore", label: "Explore", layer: "change", purpose: "Look at the desired state and the options to reach it.", prompts: ["What would it look like if this worked?", "What are your options for getting there?"] },
      { id: "lay-out", label: "Lay out", layer: "transfer", purpose: "Lay out the plan and how you will keep it going.", prompts: ["What is the plan, step by step?", "How will you hold yourself to it?"] },
    ],
  },
  {
    id: "star",
    name: "STAR",
    summary: "Situation, Task, Action, Result. Works well for reviewing a real event or preparing evidence.",
    stages: [
      { id: "situation", label: "Situation", layer: "insight", purpose: "Describe what actually happened, with enough detail to see your own pattern in it.", prompts: ["Walk me through the moment. What was going on?", "Who was involved, and what was at stake?"] },
      { id: "task", label: "Task", layer: "relationship", purpose: "Be clear what was being asked of you and what you wanted from it.", prompts: ["What was your part, and what did you want to achieve?", "What did others expect of you here?"] },
      { id: "action", label: "Action", layer: "change", purpose: "Look at what you did, and what you would do differently.", prompts: ["What did you do, step by step?", "What would you change if it came up again?"] },
      { id: "result", label: "Result", layer: "transfer", purpose: "Name the outcome and carry the learning into daily work.", prompts: ["What happened as a result?", "What will you take from this into the next one?"] },
    ],
  },
];

export const getModel = (id: string | null | undefined): CoachingModel => COACHING_MODELS.find((m) => m.id === id) ?? COACHING_MODELS[0]!;

/** The stages of a model that serve the session's current layer. Empty when the model has none (say so, do not invent one). */
export function lensFor(modelId: string | null | undefined, layer: Layer) {
  const m = getModel(modelId);
  if (m.id === DEFAULT_MODEL) return null;
  return { model: m.name, stages: m.stages.filter((s) => s.layer === layer).map(({ label, purpose, prompts }) => ({ label, purpose, prompts })) };
}
