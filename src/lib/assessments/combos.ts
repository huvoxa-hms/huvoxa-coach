import { zoneOf, type Zone } from "./story";
import { getAssessment } from "./registry";

/**
 * Combinations: what two scales say together that neither says alone. Pair rules are authored coaching hypotheses
 * (original wording), matched on bands (high, low). Within one assessment, or across two. A combination is a prompt to
 * explore with the coachee, never a verdict.
 */
export type Ref = [assessmentId: string, scale: string, zone: "high" | "low"];
export type Combo = {
  id: string;
  a: Ref;
  b: Ref;
  title: string;
  /** What the two together tell us. */
  tells: string;
  /** How it tends to play out at work. */
  plays: string;
  /** How to coach it. */
  coach: string;
  /** A question to ask. */
  ask: string;
};

const HDS = "hogan-hds", DISC = "disc", EQ = "eqi", HPI = "hogan-hpi", FIRO = "firo-b", TKI = "tki", NEO = "neo", LCP = "lcp", MBTI = "mbti";

export const COMBOS: Combo[] = [
  // ---- Hogan HDS: two derailers together ----
  { id: "hds-bold-skeptical", a: [HDS, "Bold", "high"], b: [HDS, "Skeptical", "high"], title: "Confident and distrustful",
    tells: "They are sure of their own judgement and expect others to be wrong, hidden-agenda or out for themselves. Self-belief with suspicion: the combination makes it hard to be told anything.",
    plays: "Feedback is brushed off twice: once because 'I know better' and once because 'what do they want?'. Challenge is read as an attack. Good people stop offering it, and the leader hears less each month without noticing.",
    coach: "Do not argue the point. Build one trusted source of honest feedback and agree how they will receive it: listen to the end, say thanks, wait a day before reacting. Test one suspicion against facts each week. Use their confidence: ask them to be the first to ask 'what am I missing?'.",
    ask: "Who tells you things you do not want to hear, and what happens to them afterwards?" },
  { id: "hds-bold-colorful", a: [HDS, "Bold", "high"], b: [HDS, "Colorful", "high"], title: "Big presence, big ego",
    tells: "Charisma plus self-belief. They take the room, and they like it.",
    plays: "Inspiring early, tiring later. Others get little air time, details slip and the team becomes an audience.",
    coach: "Keep the energy and change the ratio: speak last, ask two questions before offering a view, and credit someone else in public each week.",
    ask: "In your last meeting, who spoke most, and who did not speak at all?" },
  { id: "hds-excitable-skeptical", a: [HDS, "Excitable", "high"], b: [HDS, "Skeptical", "high"], title: "Quick to anger, slow to trust",
    tells: "Strong reactions meeting a belief that people cannot be trusted. Frustration quickly turns into blame.",
    plays: "Setbacks get read as someone's fault. People learn to bring only good news.",
    coach: "Separate the two steps: first settle the feeling (a pause routine), then check the story ('what do I know, what am I assuming?'). Practise asking one open question before blaming.",
    ask: "What do you assume about the person when something goes wrong?" },
  { id: "hds-cautious-dutiful", a: [HDS, "Cautious", "high"], b: [HDS, "Dutiful", "high"], title: "Safe, agreeable and stuck",
    tells: "Fear of being wrong plus a wish to please. Few risks, few objections and few decisions of their own.",
    plays: "They wait to be told, avoid being the one who disagrees, and drift behind the people who push.",
    coach: "Make decisions small and reversible so risk is survivable. Ask for their view first, then rehearse a respectful no. Agree one decision a week they take without checking.",
    ask: "What decision are you waiting for permission to make?" },
  { id: "hds-diligent-dutiful", a: [HDS, "Diligent", "high"], b: [HDS, "Dutiful", "high"], title: "Overworked and over-pleasing",
    tells: "High standards plus a need to keep others happy: they take on everything and refuse nothing.",
    plays: "Quiet overload, then a sudden drop in energy. They do not delegate and rarely say what they need.",
    coach: "Coach prioritising and saying no: one thing they stop, one thing they hand over, one request they decline politely, each with a fallback line.",
    ask: "What are you carrying that someone else could own?" },
  { id: "hds-mischievous-bold", a: [HDS, "Mischievous", "high"], b: [HDS, "Bold", "high"], title: "Charming rule-bender",
    tells: "Confidence plus a taste for risk and testing limits. They believe they can get away with it.",
    plays: "Quick wins and fast progress, then a shortcut that backfires. Rules apply to others.",
    coach: "Agree the lines they will not cross and who checks. Use their appetite for risk on legitimate challenges, and ask what they would do if everyone saw the decision.",
    ask: "Which rule do you think does not apply to you, and who else is affected if it goes wrong?" },
  { id: "hds-reserved-skeptical", a: [HDS, "Reserved", "high"], b: [HDS, "Skeptical", "high"], title: "Distant and wary",
    tells: "Little contact plus little trust: people do not know them, and they do not let people in.",
    plays: "Teams feel kept at arm's length. Problems are found late because nobody checks in with them.",
    coach: "Small, regular contact beats big gestures: one personal check-in a week, and say what they appreciate out loud. Share one reason behind each decision.",
    ask: "What do your people know about how you think of them?" },
  { id: "hds-leisurely-skeptical", a: [HDS, "Leisurely", "high"], b: [HDS, "Skeptical", "high"], title: "Polite yes, quiet no",
    tells: "They resist demands quietly and suspect the motives behind them. It shows as slow delivery, not as an argument.",
    plays: "Agreement in the room, little movement afterwards. Others cannot tell where they stand.",
    coach: "Make disagreement safe to say out loud in the room. Agree small commitments with dates, and review them together.",
    ask: "What did you agree to this month that you did not mean?" },
  { id: "hds-imaginative-colorful", a: [HDS, "Imaginative", "high"], b: [HDS, "Colorful", "high"], title: "Ideas on stage",
    tells: "Lots of ideas and the charm to sell them.",
    plays: "Direction changes often and follow-through belongs to someone else.",
    coach: "Limit to one idea at a time, with an owner and a date. Ask who will deliver it before they present it.",
    ask: "Which of your ideas from last quarter is finished?" },
  { id: "hds-diligent-cautious", a: [HDS, "Diligent", "high"], b: [HDS, "Cautious", "high"], title: "Perfect before it ships",
    tells: "Exacting standards plus fear of failing in public.",
    plays: "Work is late, micromanaged and reworked. The team learns not to show anything unfinished.",
    coach: "Define 'good enough' before starting, release in drafts, and name the one detail that really matters.",
    ask: "What would happen if it went out 80 per cent finished?" },

  // ---- DiSC ----
  { id: "disc-d-high-i-low", a: [DISC, "Dominance", "high"], b: [DISC, "Influence", "low"], title: "Driven but unwarmed",
    tells: "Push for results without the social ease that softens it. They are direct, and not trying to be liked.",
    plays: "People feel directed and not heard. Results come, relationships pay for them.",
    coach: "Do not try to lower the D. Add a relationship habit before every request: a question or a thank you. Ask people how it landed.",
    ask: "How do people feel after a conversation with you?" },
  { id: "disc-d-high-s-low", a: [DISC, "Dominance", "high"], b: [DISC, "Steadiness", "low"], title: "Fast and restless",
    tells: "High drive with little patience for steadiness: pace is the setting.",
    plays: "Change after change, and a team that cannot keep up.",
    coach: "Agree a rhythm: what stays stable this quarter, and when change is announced.",
    ask: "How much change can your team absorb before it stops delivering?" },
  { id: "disc-i-high-s-low", a: [DISC, "Influence", "high"], b: [DISC, "Steadiness", "low"], title: "Energy without follow-through",
    tells: "Lots of enthusiasm and a restless streak: starting is easier than staying.",
    plays: "Warm and exciting at the start, patchy afterwards. People remember the promises.",
    coach: "Close what is open: list commitments and finish or release each. Warm contact still matters: Influence and Steadiness are the relationship scales.",
    ask: "What did you promise people that you have not yet done?" },
  { id: "disc-c-high-i-low", a: [DISC, "Conscientiousness", "high"], b: [DISC, "Influence", "low"], title: "Right but unheard",
    tells: "Accurate and careful, and reserved about selling it.",
    plays: "Good analysis that does not change decisions because it is not presented to persuade.",
    coach: "Teach the headline first: the answer in one sentence, then the evidence. Practise one stakeholder conversation before the meeting.",
    ask: "What was the last good idea of yours that nobody acted on?" },
  { id: "disc-s-high-d-low", a: [DISC, "Steadiness", "high"], b: [DISC, "Dominance", "low"], title: "Supportive but quiet",
    tells: "Reliable and considerate, less inclined to push their own view.",
    plays: "Valued by the team, overlooked by leadership, often asked to do more.",
    coach: "Build assertive moves in small steps: one view stated first in each meeting, one request made without apology.",
    ask: "What do you want that you have not asked for?" },

  // ---- EQ-i ----
  { id: "eqi-assert-high-empathy-low", a: [EQ, "Assertiveness", "high"], b: [EQ, "Empathy", "low"], title: "Clear but hard to hear",
    tells: "They say what they think, and miss how it is landing.",
    plays: "Others comply or withdraw. Direct is read as dismissive.",
    coach: "Add a check after every point: 'how does that sound to you?'. Name the other person's likely view before giving yours. Empathy is trainable: practise listening for feeling, not only fact.",
    ask: "What did the other person feel at the end of your last disagreement?" },
  { id: "eqi-stress-low-impulse-low", a: [EQ, "Stress Tolerance", "low"], b: [EQ, "Impulse Control", "low"], title: "Pressure triggers quick reactions",
    tells: "Pressure arrives hard and the pause before acting is short.",
    plays: "Hasty emails, sharp words, decisions regretted the next day.",
    coach: "Build a gap: a rule for sleeping on difficult messages, a two-minute reset, and a trigger log for a week.",
    ask: "What was the last thing you said or sent that you wished you could take back?" },
  { id: "eqi-selfaware-low-selfreg", a: [EQ, "Emotional Self-Awareness", "low"], b: [EQ, "Stress Tolerance", "low"], title: "Stress they cannot name",
    tells: "They feel the strain without knowing what it is made of.",
    plays: "Mood shows up as irritability or withdrawal, and others notice first.",
    coach: "Start with naming: a daily one-word check-in, then connect it to events. Awareness before regulation.",
    ask: "What was your body doing the last time you were stressed?" },

  // ---- Hogan HPI ----
  { id: "hpi-ambition-high-adjust-low", a: [HPI, "Ambition", "high"], b: [HPI, "Adjustment", "low"], title: "Driven and self-critical",
    tells: "Big goals and a harsh inner critic: pressure is felt personally.",
    plays: "High effort, with visible tension after setbacks. Feedback stings.",
    coach: "Work on recovery and self-talk: what they say to themselves after a miss, and what they would say to a colleague.",
    ask: "How long does a setback stay with you?" },
  { id: "hpi-ambition-high-sens-low", a: [HPI, "Ambition", "high"], b: [HPI, "Interpersonal Sensitivity", "low"], title: "Ambition without softness",
    tells: "They push for position and are not tuned to how it feels to others.",
    plays: "Results and enemies in the same week.",
    coach: "Build stakeholder habits: who is affected before every decision, and one acknowledgement per request.",
    ask: "Who would say you got ahead at their expense?" },
  { id: "hpi-prudence-low-ambition-high", a: [HPI, "Prudence", "low"], b: [HPI, "Ambition", "high"], title: "Fast mover, loose on detail",
    tells: "Drive plus a light touch with rules and process.",
    plays: "Quick progress and avoidable mistakes.",
    coach: "Pair them with a checker, and agree two non-negotiable controls.",
    ask: "Which detail has caught you out before?" },

  // ---- FIRO-B ----
  { id: "firo-control-gap", a: [FIRO, "Expressed Control", "high"], b: [FIRO, "Wanted Control", "low"], title: "Lead, do not be led",
    tells: "They take charge and do not want direction. A strong preference for running things themselves.",
    plays: "Hard to be a follower and hard to delegate well to peers.",
    coach: "Agree when to lead and when to follow. Practise asking for input before deciding.",
    ask: "When did you last follow someone else's plan?" },
  { id: "firo-affection-gap", a: [FIRO, "Wanted Affection", "high"], b: [FIRO, "Expressed Affection", "low"], title: "Wants warmth, gives little",
    tells: "They need closeness and find it hard to offer it first.",
    plays: "Waiting to be approached, and misread as cold.",
    coach: "Take the first step on small things: a greeting, thanks, a question about their week.",
    ask: "What would make people feel closer to you?" },

  // ---- TKI ----
  { id: "tki-competing-avoiding", a: [TKI, "Competing", "high"], b: [TKI, "Collaborating", "low"], title: "Win or leave it",
    tells: "They go for the win and rarely work for a shared answer.",
    plays: "Fast decisions, little buy-in. Others comply or avoid them.",
    coach: "Pick one disagreement a week to work through to a shared solution. Ask for the other view first.",
    ask: "When did a disagreement end with both sides better off?" },
  { id: "tki-avoid-accommodate", a: [TKI, "Avoiding", "high"], b: [TKI, "Accommodating", "high"], title: "Keeps the peace, loses the point",
    tells: "They step around conflict or give way. Their own needs rarely reach the table.",
    plays: "Resentment builds quietly and problems surface late.",
    coach: "Rehearse one respectful 'I see it differently'. Start with low-stakes issues.",
    ask: "What did you let go of this month that mattered to you?" },

  // ---- NEO ----
  { id: "neo-n-high-c-high", a: [NEO, "Neuroticism", "high"], b: [NEO, "Conscientiousness", "high"], title: "Careful and anxious",
    tells: "Strong standards plus strong worry: effort is fuelled by fear of getting it wrong.",
    plays: "Reliable and tense. Over-checking, over-preparing.",
    coach: "Define done in advance. Build a recovery habit. Aim at behaviour, since the trait will not shift much.",
    ask: "What are you checking that does not need checking?" },
  { id: "neo-e-low-o-high", a: [NEO, "Extraversion", "low"], b: [NEO, "Openness", "high"], title: "Quiet ideas",
    tells: "Plenty going on inside, less shown outside.",
    plays: "Good ideas that others do not hear.",
    coach: "Share thinking earlier and in writing. Pick one forum to be visible in.",
    ask: "Which of your ideas has not been heard?" },
  { id: "neo-a-low-e-high", a: [NEO, "Agreeableness", "low"], b: [NEO, "Extraversion", "high"], title: "Forceful in the room",
    tells: "Outgoing and challenging: they are heard, and they push back.",
    plays: "Energy for debate, little patience for harmony.",
    coach: "Add listening before challenging and name what is right in the other view.",
    ask: "Who has stopped arguing with you, and why?" },

  // ---- LCP ----
  { id: "lcp-reactive-high-creative-low", a: [LCP, "Reactive Tendencies", "high"], b: [LCP, "Creative Competencies", "low"], title: "Protection over purpose",
    tells: "More of their energy goes into protecting themselves than into creating results.",
    plays: "Careful and controlled, less innovative and less trusted by others.",
    coach: "Find the fear underneath the dominant reactive style and test it with a small, safe experiment. Trainable: re-measure after six to eight weeks.",
    ask: "What are you protecting by working this way?" },

  // ---- Cross-assessment ----
  { id: "x-bold-lowempathy", a: [HDS, "Bold", "high"], b: [EQ, "Empathy", "low"], title: "Sure of themselves and not tuned in",
    tells: "Two sources agree: the self-belief is strong and the reading of others is weak. Worth treating as a real pattern.",
    plays: "Others stop offering ideas. Confidence is read as dismissal.",
    coach: "Build empathy as a skill: reflect back what someone said before answering. Track how often they ask a question before stating a view.",
    ask: "How many questions did you ask in your last meeting compared with points you made?" },
  { id: "x-d-bold", a: [DISC, "Dominance", "high"], b: [HDS, "Bold", "high"], title: "Natural driver, overplayed",
    tells: "The style (DiSC) and the risk (Hogan) agree. The driving style is a preference and will stay. Under pressure it is likely to tip into Bold.",
    plays: "Strong results, and a team that stops challenging.",
    coach: "Do not move the D. Coach the Bold: how they behave when pushed, and how they ask for challenge.",
    ask: "What does your team do differently when you are under pressure?" },
  { id: "x-ambition-bold", a: [HPI, "Ambition", "high"], b: [HDS, "Bold", "high"], title: "Ambition meets self-belief",
    tells: "The everyday drive (HPI) and the stress-time risk (HDS) point the same way: strong early results, a risk of overreach.",
    plays: "Fast rise, then resistance to feedback as stakes grow.",
    coach: "Use the ambition: link it to being seen as a leader who develops others. Build a feedback habit before the stakes get higher.",
    ask: "What would a leader at the next level do differently from you?" },
  { id: "x-stress-excitable", a: [EQ, "Stress Tolerance", "low"], b: [HDS, "Excitable", "high"], title: "Pressure and volatility",
    tells: "Self-reported low stress tolerance and a Hogan Excitable score point to the same pattern from two angles.",
    plays: "Mood swings visible under deadline, with the team adjusting around them.",
    coach: "Start with recovery routines and early-warning signs. Coach the reset, not the reaction.",
    ask: "What are the first signs that you are tipping, and who sees them first?" },
  { id: "x-neuro-adjust", a: [NEO, "Neuroticism", "high"], b: [HPI, "Adjustment", "low"], title: "Strain confirmed twice",
    tells: "Two personality assessments agree that pressure is felt strongly. This is a stable finding and not a bad day.",
    plays: "Hard on themselves, careful with others, slower to recover.",
    coach: "Treat it as a trait: build routines and supports, not a target score.",
    ask: "What helps you recover, and what gets in the way?" },
];

export type ScoreSet = Record<string, Record<string, number>>; // assessmentId -> scale -> score

/** Which combinations apply to these scores. Ignores a rule when either scale is missing. */
export function matchCombos(all: ScoreSet, only?: string): Combo[] {
  const zoneFor = (r: Ref): Zone | null => {
    const sc = all[r[0]]?.[r[1]];
    const s = getAssessment(r[0])?.scales.find((x) => x.name === r[1]);
    if (sc === undefined || !s) return null;
    return zoneOf((sc - s.min) / (s.max - s.min));
  };
  return COMBOS.filter((c) => (!only || c.a[0] === only || c.b[0] === only) && zoneFor(c.a) === c.a[2] && zoneFor(c.b) === c.b[2]);
}
