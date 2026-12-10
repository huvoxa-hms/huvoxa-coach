/**
 * The assessment catalogue: every tool a coach can use with a coachee, in one list.
 * Questionnaires are completed by the coachee in the app. Assessments are done elsewhere; the coach uploads the report
 * (or types the scores). The 360 is completed by raters. Example outcomes are invented sample data, never a real person.
 * Scale names follow each publisher's public scale or factor names. The app never supplies the instruments themselves
 * and shows scores only: it does not interpret an instrument it has no approved framework for.
 */
export type ExampleBar = { label: string; score: number };
export type Example = {
  chart: "bars" | "radar" | "gap" | "pairs";
  rows: ExampleBar[];
  /** Second series for "gap" (importance) and "pairs" (self vs others). */
  rows2?: ExampleBar[];
  max?: number;
  reading: string;
  ask: string[];
};
export type CatalogueItem = {
  id: string;
  kind: "questionnaire" | "assessment" | "360";
  name: string;
  by: string;
  category: string;
  tint: string;
  blurb: string;
  measures: string;
  format: string;
  use: string;
  scales?: string[];
  min?: number;
  max?: number;
  example: Example;
};

const ASK_SCORES = ["Which of these scores do you recognise? Which surprise you?", "Where does this help you in your current role, and where does it get in the way?", "What one thing would you try differently this month?"];

export const CATALOGUE: CatalogueItem[] = [
  // ---------- Questionnaires the coachee completes in the app ----------
  {
    id: "needs-analysis", kind: "questionnaire", name: "Needs analysis", by: "Huvoxa", category: "Start here", tint: "#00cabb",
    blurb: "Where does this person want to grow, and how ready are they?", measures: "Importance against satisfaction across nine leadership areas, plus readiness to change.",
    format: "Coachee completes it in their app · 12 min", use: "Send before the first session. Open with the biggest gap.",
    example: { chart: "gap", max: 10, rows: [{ label: "Clarity of direction", score: 4 }, { label: "Communication and influence", score: 6 }, { label: "Relationships and trust", score: 7 }, { label: "Delegation and ownership", score: 3 }, { label: "Leadership presence", score: 6 }], rows2: [{ label: "Clarity of direction", score: 9 }, { label: "Communication and influence", score: 8 }, { label: "Relationships and trust", score: 8 }, { label: "Delegation and ownership", score: 9 }, { label: "Leadership presence", score: 7 }],
      reading: "Delegation and ownership shows the widest gap: very important, low satisfaction. That is the likely first coaching goal.", ask: ["Delegation matters a lot to you and feels hard right now. What is happening there?", "If this moved from 3 to 5, what would be different on a normal Tuesday?"] },
  },
  {
    id: "wheel-of-life", kind: "questionnaire", name: "Wheel of life", by: "Huvoxa", category: "Whole person", tint: "#7c6cf0",
    blurb: "A picture of balance across eight areas of life.", measures: "Satisfaction from 1 to 10 in each life area.", format: "Coachee completes it in their app · 4 min", use: "Early on, or when work seems to be crowding out everything else.",
    example: { chart: "radar", max: 10, rows: [{ label: "Work", score: 8 }, { label: "Health", score: 4 }, { label: "Family", score: 6 }, { label: "Friends", score: 5 }, { label: "Money", score: 7 }, { label: "Growth", score: 6 }, { label: "Fun", score: 3 }, { label: "Home", score: 7 }],
      reading: "A strong work score with low health and fun: a lopsided wheel. The three lowest areas are listed for the conversation.", ask: ["Which low area matters most right now?", "What would one point higher look like?"] },
  },
  {
    id: "working-style", kind: "questionnaire", name: "Working style starter", by: "Huvoxa", category: "How they work", tint: "#e8913a",
    blurb: "Five everyday working preferences, to adapt how you coach.", measures: "Structure, pace, people focus, openness to change, composure under pressure.", format: "Coachee completes it in their app · 6 min", use: "Early, to shape pace and style. Not a validated test and never a type.",
    example: { chart: "bars", rows: [{ label: "Structure and detail", score: 78 }, { label: "Pace and urgency", score: 35 }, { label: "People focus", score: 62 }, { label: "Openness to change", score: 55 }, { label: "Composure under pressure", score: 30 }],
      reading: "Careful and structured, slower pace, feels pressure strongly. Give time to think and avoid surprise stretches.", ask: ["How do you like to prepare before a hard conversation?", "What helps you stay steady when stakes are high?"] },
  },
  {
    id: "change-readiness", kind: "questionnaire", name: "Readiness for change", by: "Huvoxa", category: "Making it happen", tint: "#3aa6e8",
    blurb: "What is helping or blocking a change.", measures: "Wanting it, believing they can, having room, having support.", format: "Coachee completes it in their app · 4 min", use: "When a change keeps being discussed but not done.",
    example: { chart: "bars", rows: [{ label: "Wanting it", score: 82 }, { label: "Believing I can", score: 40 }, { label: "Having room", score: 25 }, { label: "Having support", score: 60 }],
      reading: "They want it but have little room. Shrink the experiment before pushing for action.", ask: ["What is the smallest version of this you could try?", "What would you need to drop to make room?"] },
  },
  {
    id: "energy-check", kind: "questionnaire", name: "Energy and stretch check", by: "Huvoxa", category: "Wellbeing at work", tint: "#e85a8a",
    blurb: "How much is left in the tank?", measures: "Energy and how stretched they feel at work. Not a wellbeing screen.", format: "Coachee completes it in their app · 2 min", use: "When workload or tiredness comes up, before asking for a big stretch.",
    example: { chart: "bars", rows: [{ label: "Energy", score: 30 }, { label: "Stretch", score: 85 }],
      reading: "Low energy with high stretch: ask for less, not more. Try an energy audit.", ask: ["What gives you energy at work? What drains it?"] },
  },

  // ---------- Assessments done elsewhere; the coach uploads the report ----------
  { id: "hogan-hds", kind: "assessment", name: "Hogan Development Survey (HDS)", by: "Hogan Assessments", category: "Derailment risk", tint: "#c2410c",
    blurb: "How strengths overplay under pressure.", measures: "Eleven derailers that show up in stress or when guard is down.", format: "Upload the report PDF", use: "Pick the two or three highest scores that touch the coaching goal. Pair with an HDS 360 for how it lands on others.",
    scales: ["Excitable", "Skeptical", "Cautious", "Reserved", "Leisurely", "Bold", "Mischievous", "Colorful", "Imaginative", "Diligent", "Dutiful"],
    example: { chart: "bars", rows: [{ label: "Excitable", score: 35 }, { label: "Skeptical", score: 82 }, { label: "Cautious", score: 48 }, { label: "Reserved", score: 70 }, { label: "Bold", score: 88 }, { label: "Diligent", score: 76 }], reading: "Sample: Bold, Skeptical and Diligent are high. These are the scores to explore first, in the coachee's own words.", ask: ASK_SCORES } },
  { id: "hogan-hpi", kind: "assessment", name: "Hogan Personality Inventory (HPI)", by: "Hogan Assessments", category: "Personality", tint: "#0e7490",
    blurb: "Everyday personality at its best.", measures: "Seven scales of day-to-day behaviour and reputation.", format: "Upload the report PDF", use: "Use to understand how others usually experience the coachee.",
    scales: ["Adjustment", "Ambition", "Sociability", "Interpersonal Sensitivity", "Prudence", "Inquisitive", "Learning Approach"],
    example: { chart: "bars", rows: [{ label: "Adjustment", score: 64 }, { label: "Ambition", score: 90 }, { label: "Sociability", score: 40 }, { label: "Interpersonal Sensitivity", score: 28 }, { label: "Prudence", score: 72 }, { label: "Inquisitive", score: 55 }, { label: "Learning Approach", score: 61 }], reading: "Sample: high ambition with lower interpersonal sensitivity. Explore how drive and warmth balance in daily work.", ask: ASK_SCORES } },
  { id: "hogan-mvpi", kind: "assessment", name: "Hogan MVPI", by: "Hogan Assessments", category: "Motives and values", tint: "#4d7c0f",
    blurb: "What drives and satisfies them.", measures: "Ten core motives and values.", format: "Upload the report PDF", use: "Use for fit: which environment energises or drains them.",
    scales: ["Aesthetic", "Affiliation", "Altruistic", "Commercial", "Hedonistic", "Power", "Recognition", "Science", "Security", "Tradition"],
    example: { chart: "bars", rows: [{ label: "Power", score: 85 }, { label: "Recognition", score: 72 }, { label: "Affiliation", score: 30 }, { label: "Security", score: 22 }, { label: "Science", score: 66 }], reading: "Sample: motivated by influence and recognition, less by stability. Check how their current role feeds that.", ask: ASK_SCORES } },
  { id: "mbti", kind: "assessment", name: "MBTI", by: "The Myers-Briggs Company", category: "Personality type", tint: "#9333ea",
    blurb: "Preferences for how they take in and decide.", measures: "Four preference pairs. Enter the clarity score for the first pole of each.", format: "Upload the report PDF", use: "A conversation tool about preferences, not a measure of ability.",
    scales: ["Extraversion", "Sensing", "Thinking", "Judging"],
    example: { chart: "bars", rows: [{ label: "Extraversion", score: 30 }, { label: "Sensing", score: 20 }, { label: "Thinking", score: 70 }, { label: "Judging", score: 80 }], reading: "Sample: leans Introversion, Intuition, Thinking, Judging. Use it to talk about how they prefer to work, not who they are.", ask: ASK_SCORES } },
  { id: "disc", kind: "assessment", name: "DiSC", by: "Wiley", category: "Behaviour style", tint: "#dc2626",
    blurb: "A simple language for behaviour style.", measures: "Dominance, Influence, Steadiness, Conscientiousness.", format: "Upload the report PDF", use: "Good for team and communication coaching.",
    scales: ["Dominance", "Influence", "Steadiness", "Conscientiousness"],
    example: { chart: "bars", rows: [{ label: "Dominance", score: 80 }, { label: "Influence", score: 55 }, { label: "Steadiness", score: 25 }, { label: "Conscientiousness", score: 45 }], reading: "Sample: a direct, fast style with low steadiness. Explore how that lands on a more careful team.", ask: ASK_SCORES } },
  { id: "cliftonstrengths", kind: "assessment", name: "CliftonStrengths", by: "Gallup", category: "Strengths", tint: "#0891b2",
    blurb: "Where natural talent sits.", measures: "The four strength domains. Enter each domain's share from the report.", format: "Upload the report PDF", use: "Start from strengths, then ask how to use them on the goal.",
    scales: ["Executing", "Influencing", "Relationship Building", "Strategic Thinking"],
    example: { chart: "bars", rows: [{ label: "Executing", score: 30 }, { label: "Influencing", score: 40 }, { label: "Relationship Building", score: 55 }, { label: "Strategic Thinking", score: 75 }], reading: "Sample: strongest in Strategic Thinking. Ask where that shows up and where execution needs partners.", ask: ASK_SCORES } },
  { id: "neo", kind: "assessment", name: "NEO personality inventory", by: "PAR", category: "Personality (Big Five)", tint: "#0d9488",
    blurb: "The most researched personality model.", measures: "Neuroticism, Extraversion, Openness, Agreeableness, Conscientiousness.", format: "Upload the report PDF", use: "Use for depth on working style and stress response.",
    scales: ["Neuroticism", "Extraversion", "Openness", "Agreeableness", "Conscientiousness"],
    example: { chart: "bars", rows: [{ label: "Neuroticism", score: 35 }, { label: "Extraversion", score: 60 }, { label: "Openness", score: 82 }, { label: "Agreeableness", score: 45 }, { label: "Conscientiousness", score: 70 }], reading: "Sample: open, conscientious, steady. A reliable innovator.", ask: ASK_SCORES } },
  { id: "shl-opq", kind: "assessment", name: "SHL OPQ", by: "SHL", category: "Work personality", tint: "#2563eb",
    blurb: "Work-related personality across three domains.", measures: "Relationships, Thinking Style, Feelings and Emotions.", format: "Upload the report PDF", use: "Common in selection; useful to compare with how the coachee sees themselves.",
    scales: ["Relationships", "Thinking Style", "Feelings and Emotions"],
    example: { chart: "bars", rows: [{ label: "Relationships", score: 66 }, { label: "Thinking Style", score: 74 }, { label: "Feelings and Emotions", score: 40 }], reading: "Sample: strong on thinking style, quieter on emotional expression.", ask: ASK_SCORES } },
  { id: "16pf", kind: "assessment", name: "16PF", by: "IPAT", category: "Personality", tint: "#7c3aed",
    blurb: "Sixteen primary factors in five global factors.", measures: "Extraversion, Anxiety, Tough-Mindedness, Independence, Self-Control.", format: "Upload the report PDF", use: "Use the global factors to open the conversation.",
    scales: ["Extraversion", "Anxiety", "Tough-Mindedness", "Independence", "Self-Control"],
    example: { chart: "bars", rows: [{ label: "Extraversion", score: 55 }, { label: "Anxiety", score: 30 }, { label: "Tough-Mindedness", score: 62 }, { label: "Independence", score: 80 }, { label: "Self-Control", score: 70 }], reading: "Sample: independent and self-controlled with low anxiety.", ask: ASK_SCORES } },
  { id: "birkman", kind: "assessment", name: "Birkman Method", by: "Birkman International", category: "Behaviour and needs", tint: "#ea580c",
    blurb: "Usual behaviour versus what they need.", measures: "Interests, Usual Behavior, Needs, Stress Behavior.", format: "Upload the report PDF", use: "Explore the gap between how they come across and what they need.",
    scales: ["Interests", "Usual Behavior", "Needs", "Stress Behavior"],
    example: { chart: "bars", rows: [{ label: "Interests", score: 60 }, { label: "Usual Behavior", score: 75 }, { label: "Needs", score: 40 }, { label: "Stress Behavior", score: 55 }], reading: "Sample: usual behaviour is stronger than needs, so others may miss what they need.", ask: ASK_SCORES } },
  { id: "insights", kind: "assessment", name: "Insights Discovery", by: "Insights Learning & Development", category: "Colour energies", tint: "#e11d48",
    blurb: "Four colour energies.", measures: "Fiery Red, Sunshine Yellow, Earth Green, Cool Blue.", format: "Upload the report PDF", use: "Strong for team sessions and communication.",
    scales: ["Fiery Red", "Sunshine Yellow", "Earth Green", "Cool Blue"],
    example: { chart: "bars", rows: [{ label: "Fiery Red", score: 40 }, { label: "Sunshine Yellow", score: 30 }, { label: "Earth Green", score: 70 }, { label: "Cool Blue", score: 85 }], reading: "Sample: Cool Blue and Earth Green lead: analytical and caring.", ask: ASK_SCORES } },
  { id: "firo-b", kind: "assessment", name: "FIRO-B", by: "The Myers-Briggs Company", category: "Interpersonal needs", tint: "#0369a1",
    blurb: "What they give and want in relationships.", measures: "Inclusion, Control, Affection, each expressed and wanted (0 to 9).", format: "Upload the report PDF", use: "Look for gaps between expressed and wanted.", min: 0, max: 9,
    scales: ["Expressed Inclusion", "Wanted Inclusion", "Expressed Control", "Wanted Control", "Expressed Affection", "Wanted Affection"],
    example: { chart: "bars", max: 9, rows: [{ label: "Expressed Inclusion", score: 3 }, { label: "Wanted Inclusion", score: 7 }, { label: "Expressed Control", score: 8 }, { label: "Wanted Control", score: 2 }, { label: "Expressed Affection", score: 4 }, { label: "Wanted Affection", score: 5 }], reading: "Sample: expresses a lot of control but wants little; wants more inclusion than they give.", ask: ASK_SCORES } },
  { id: "belbin", kind: "assessment", name: "Belbin team roles", by: "Belbin", category: "Team roles", tint: "#16a34a",
    blurb: "Which roles they bring to a team.", measures: "Nine team roles.", format: "Upload the report PDF", use: "Use in team coaching.",
    scales: ["Plant", "Resource Investigator", "Co-ordinator", "Shaper", "Monitor Evaluator", "Teamworker", "Implementer", "Completer Finisher", "Specialist"],
    example: { chart: "bars", rows: [{ label: "Plant", score: 80 }, { label: "Shaper", score: 70 }, { label: "Monitor Evaluator", score: 60 }, { label: "Teamworker", score: 25 }, { label: "Completer Finisher", score: 20 }], reading: "Sample: ideas and drive, less on follow-through. Pair with a finisher.", ask: ASK_SCORES } },
  { id: "tki", kind: "assessment", name: "Thomas-Kilmann (TKI)", by: "The Myers-Briggs Company", category: "Conflict style", tint: "#b45309",
    blurb: "How they handle conflict.", measures: "Competing, Collaborating, Compromising, Avoiding, Accommodating (0 to 12).", format: "Upload the report PDF", use: "Use before a hard conversation.", min: 0, max: 12,
    scales: ["Competing", "Collaborating", "Compromising", "Avoiding", "Accommodating"],
    example: { chart: "bars", max: 12, rows: [{ label: "Competing", score: 9 }, { label: "Collaborating", score: 6 }, { label: "Compromising", score: 7 }, { label: "Avoiding", score: 3 }, { label: "Accommodating", score: 5 }], reading: "Sample: leans competing, rarely avoids. Explore when a softer approach would work better.", ask: ASK_SCORES } },
  { id: "eqi", kind: "assessment", name: "EQ-i 2.0", by: "Multi-Health Systems", category: "Emotional intelligence", tint: "#db2777",
    blurb: "Emotional and social skills.", measures: "Five composites (standard scores).", format: "Upload the report PDF", use: "Open with the highest composite, then the lowest.", min: 40, max: 160,
    scales: ["Self-Perception", "Self-Expression", "Interpersonal", "Decision Making", "Stress Management"],
    example: { chart: "bars", max: 160, rows: [{ label: "Self-Perception", score: 105 }, { label: "Self-Expression", score: 92 }, { label: "Interpersonal", score: 112 }, { label: "Decision Making", score: 98 }, { label: "Stress Management", score: 85 }], reading: "Sample: strong interpersonally, lower on stress management.", ask: ASK_SCORES } },
  { id: "lcp", kind: "assessment", name: "Leadership Circle Profile", by: "The Leadership Circle", category: "Leadership", tint: "#1d4ed8",
    blurb: "Creative competencies against reactive tendencies.", measures: "Creative Competencies and Reactive Tendencies.", format: "Upload the report PDF", use: "Explore which reactive tendencies get in the way of the creative ones.",
    scales: ["Creative Competencies", "Reactive Tendencies"],
    example: { chart: "bars", rows: [{ label: "Creative Competencies", score: 58 }, { label: "Reactive Tendencies", score: 72 }], reading: "Sample: reactive tendencies are higher than creative competencies. Explore what triggers them.", ask: ASK_SCORES } },
  { id: "korn-ferry", kind: "assessment", name: "Korn Ferry Leadership Architect", by: "Korn Ferry", category: "Leadership", tint: "#334155",
    blurb: "Leadership competencies in four factors.", measures: "Thought, Results, People, Self.", format: "Upload the report PDF", use: "Pick one factor as the development focus.",
    scales: ["Thought", "Results", "People", "Self"],
    example: { chart: "bars", rows: [{ label: "Thought", score: 70 }, { label: "Results", score: 80 }, { label: "People", score: 35 }, { label: "Self", score: 55 }], reading: "Sample: strong on results, weaker on people. A clear focus for coaching.", ask: ASK_SCORES } },
  { id: "enneagram", kind: "assessment", name: "Enneagram", by: "Various", category: "Motivation and type", tint: "#a21caf",
    blurb: "Nine types of motivation.", measures: "Strength of each of nine types.", format: "Upload the report PDF", use: "A reflection tool; let the coachee decide what fits.",
    scales: ["Type 1 Reformer", "Type 2 Helper", "Type 3 Achiever", "Type 4 Individualist", "Type 5 Investigator", "Type 6 Loyalist", "Type 7 Enthusiast", "Type 8 Challenger", "Type 9 Peacemaker"],
    example: { chart: "bars", rows: [{ label: "Type 3 Achiever", score: 80 }, { label: "Type 8 Challenger", score: 66 }, { label: "Type 9 Peacemaker", score: 25 }, { label: "Type 2 Helper", score: 40 }], reading: "Sample: Achiever leads. Ask what success means to them and what it costs.", ask: ASK_SCORES } },

  // ---------- 360 ----------
  { id: "hds360", kind: "360", name: "HDS 360 (self and others)", by: "Huvoxa", category: "Feedback from others", tint: "#be123c",
    blurb: "How their derailers land on the people around them.", measures: "Manager, peer and direct-report views compared with the coachee's own Hogan HDS.", format: "Raters get a private link · 10 min each", use: "Run before coaching and again later to show change. Start with the biggest blind spot.",
    example: { chart: "pairs", rows: [{ label: "Bold", score: 88 }, { label: "Skeptical", score: 82 }, { label: "Diligent", score: 76 }, { label: "Reserved", score: 70 }], rows2: [{ label: "Bold", score: 42 }, { label: "Skeptical", score: 70 }, { label: "Diligent", score: 80 }, { label: "Reserved", score: 30 }],
      reading: "Sample: self scores Bold very high but others rate it much lower: others may not see it, or the coachee manages it well. The reverse would be a blind spot.", ask: ["Where do you think others would score you differently? Why?", "What would others need to see for this to be true?"] },
  },
];

export const catalogueItem = (id: string) => CATALOGUE.find((c) => c.id === id);
