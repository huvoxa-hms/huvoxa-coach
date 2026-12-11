import type { ThemeId } from "./model-map";

/**
 * Words and weights behind the interactive story. Original wording, written for coaches.
 * Everything here is a coaching hypothesis to explore with the coachee, not a prediction.
 */

export const DOMAINS = [
  { id: "relationships", label: "Relationships", hint: "How close, easy and open people find it to work with them." },
  { id: "trust", label: "Team trust", hint: "How far others rely on them, speak up to them and share the truth." },
  { id: "results", label: "Results", hint: "How reliably they turn effort into outcomes." },
  { id: "calm", label: "Calm under pressure", hint: "How steady they and those around them stay when things get hard." },
  { id: "growth", label: "Growth and career", hint: "How far this helps or limits their development and next moves." },
] as const;
export type DomainId = (typeof DOMAINS)[number]["id"];

/** How strongly each theme drives each domain, 0 to 1. A scale takes the strongest of its themes. */
export const THEME_WEIGHTS: Record<ThemeId, Record<DomainId, number>> = {
  "self-awareness": { relationships: 0.3, trust: 0.4, results: 0.2, calm: 0.3, growth: 0.8 },
  "emotional-regulation": { relationships: 0.5, trust: 0.5, results: 0.3, calm: 0.9, growth: 0.3 },
  "drive-achievement": { relationships: 0.1, trust: 0.1, results: 0.9, calm: 0.2, growth: 0.6 },
  "influence-presence": { relationships: 0.5, trust: 0.4, results: 0.5, calm: 0.1, growth: 0.5 },
  "relationship-warmth": { relationships: 0.9, trust: 0.8, results: 0.2, calm: 0.2, growth: 0.3 },
  "collaboration-teamwork": { relationships: 0.6, trust: 0.7, results: 0.5, calm: 0.1, growth: 0.3 },
  "conflict-handling": { relationships: 0.8, trust: 0.6, results: 0.3, calm: 0.4, growth: 0.2 },
  "strategic-thinking": { relationships: 0.1, trust: 0.2, results: 0.6, calm: 0.1, growth: 0.6 },
  "creativity-innovation": { relationships: 0.1, trust: 0.1, results: 0.5, calm: 0.1, growth: 0.6 },
  "planning-execution": { relationships: 0.1, trust: 0.4, results: 0.8, calm: 0.3, growth: 0.4 },
  "adaptability-learning": { relationships: 0.2, trust: 0.2, results: 0.4, calm: 0.5, growth: 0.9 },
  "integrity-values": { relationships: 0.4, trust: 0.9, results: 0.3, calm: 0.2, growth: 0.3 },
  "decision-making": { relationships: 0.2, trust: 0.4, results: 0.7, calm: 0.4, growth: 0.4 },
  "coaching-fit": { relationships: 0.3, trust: 0.3, results: 0.1, calm: 0.1, growth: 0.3 },
  "leadership-empowerment": { relationships: 0.6, trust: 0.7, results: 0.6, calm: 0.2, growth: 0.5 },
  "derailment-risk": { relationships: 0.7, trust: 0.8, results: 0.5, calm: 0.6, growth: 0.7 },
};

export type Exercise = { title: string; how: string; minutes: number };
export type ThemeText = {
  /** What it looks like when well used. */
  gift: string;
  /** What it costs when overused or out of balance. */
  strain: string;
  /** What is missing when there is little of it. */
  gap: string;
  /** Exercises to build more of it. */
  grow: Exercise[];
  /** Exercises to bring it back in balance when overplayed. */
  temper: Exercise[];
  /** Questions for the session. */
  ask: string[];
};

const ex = (title: string, how: string, minutes: number): Exercise => ({ title, how, minutes });

export const THEME_TEXT: Record<ThemeId, ThemeText> = {
  "self-awareness": {
    gift: "Knows their own patterns and how others read them.",
    strain: "Blind spots about how they land, or too much self-scrutiny.",
    gap: "Others' view of them can come as a surprise.",
    grow: [ex("Ask three people", "Ask three colleagues what you do that helps and what gets in the way. Keep only what appears twice.", 30), ex("One-line evening review", "Each evening note one moment you would repeat and one you would redo. After two weeks, read for a theme.", 5)],
    temper: [ex("Pause before the story", "When you feel certain you are right, ask what someone who disagrees would say about you here.", 5), ex("Test the feedback", "Take one piece of feedback you disagree with and list three ways it could still be true.", 15)],
    ask: ["Where do others see you differently from how you see yourself?", "What do you do under pressure that you only notice afterwards?", "Who would tell you the truth about this?"],
  },
  "emotional-regulation": {
    gift: "Steady under pressure; people know what to expect.",
    strain: "Strong reactions that others have to manage or work around.",
    gap: "Pressure feels heavier than it needs to, and recovery is slow.",
    grow: [ex("Two-minute reset", "Before a hard conversation, slow your breathing for two minutes and name the feeling in one word.", 2), ex("Recovery routine", "Choose one thing that reliably settles you after a hard day and protect it in your diary.", 20)],
    temper: [ex("Rate, then respond", "Rate your reaction from 1 to 10 before answering a setback. Wait until it drops below 6.", 3), ex("Trigger log", "For a week note what set you off, what you did and what you wish you had done.", 10)],
    ask: ["What are the first signs that you are tipping into a reaction?", "What helps you recover, and when do you skip it?", "How do others change around you when you are under pressure?"],
  },
  "drive-achievement": {
    gift: "Pushes for progress and finishes what matters.",
    strain: "Pace and ambition that leave people and quality behind.",
    gap: "Goals stay vague and momentum is easy to lose.",
    grow: [ex("One clear target", "Write one outcome for the next 90 days, a measure for it, and the first step for this week.", 20), ex("Weekly progress check", "Every Friday write what moved, what stalled and one decision for next week.", 10)],
    temper: [ex("Bring people with you", "Before your next push, ask the people involved what they need to go at your pace.", 10), ex("Define enough", "For one task, decide in advance what good enough looks like and stop there.", 10)],
    ask: ["What do you want to be known for achieving?", "What does the drive cost you or others?", "What would you do if you could not push harder?"],
  },
  "influence-presence": {
    gift: "Comes across clearly and moves people to act.",
    strain: "Takes up the room, or persuades when listening was needed.",
    gap: "Good ideas are missed because they are said quietly or late.",
    grow: [ex("Open with the point", "In your next three messages or meetings, lead with the one sentence you want remembered.", 10), ex("Speak first, once", "In one meeting a week, be the first to share a view before it is safe.", 15)],
    temper: [ex("Ask before you tell", "In your next meeting ask for two views before you give yours.", 5), ex("Airtime check", "Notice how much of the talking is yours and aim to bring it to roughly your share.", 10)],
    ask: ["When do people really listen to you, and when do they not?", "Who is quiet around you, and why?", "What do you want people to do after hearing you?"],
  },
  "relationship-warmth": {
    gift: "People feel noticed and safe to be open with them.",
    strain: "Closeness that avoids hard messages, or warmth that is spread too thin.",
    gap: "Others can read them as distant or not interested.",
    grow: [ex("Ten-minute catch-up", "Twice a week have a short chat with no agenda with someone you rarely talk to.", 20), ex("Remember one thing", "Learn one personal detail about each person you work with closely and ask about it.", 10)],
    temper: [ex("Warm and direct", "Pick one message you have softened too much and say it plainly and kindly.", 10), ex("Choose where to invest", "List the five relationships that matter most this year and plan time for them.", 15)],
    ask: ["Who would say they feel close to you at work, and who would not?", "What do people bring to you, and what do they hold back?", "Which relationship needs your attention now?"],
  },
  "collaboration-teamwork": {
    gift: "Makes teams work better and shares credit.",
    strain: "Goes along to keep the peace or does too much for others.",
    gap: "Works alone and others are unsure what is happening.",
    grow: [ex("Share early", "Show one piece of work half-finished to a colleague and ask what they would change.", 15), ex("Name the team goal", "Start your next team meeting by saying the shared outcome in one sentence.", 5)],
    temper: [ex("Say what you need", "Tell the team one thing you need from them rather than absorbing it yourself.", 10), ex("Hand work back", "Pick one task you do for others and agree it goes back to them.", 15)],
    ask: ["What is your role when the team is at its best?", "Where do you carry too much, or hold back too much?", "Who needs to hear from you more often?"],
  },
  "conflict-handling": {
    gift: "Deals with disagreement openly and keeps the relationship.",
    strain: "Pushes, avoids or gives way more than the situation calls for.",
    gap: "Difficult conversations pile up unspoken.",
    grow: [ex("Say it in three lines", "Prepare a difficult message as: what I saw, what it did, what I would like. Say it within 48 hours.", 15), ex("Ask what they need", "In your next disagreement ask the other person what matters most to them before you reply.", 10)],
    temper: [ex("Slow the first reply", "In a disagreement wait one breath before replying and start with what you agree with.", 3), ex("Swap sides", "State the other person's case so well that they say 'yes, that is it'.", 10)],
    ask: ["What do you usually do when you disagree with someone?", "Which conversation are you putting off?", "What does it cost to leave it?"],
  },
  "strategic-thinking": {
    gift: "Sees patterns and thinks ahead of the group.",
    strain: "Stays in analysis or in the big picture while others need a decision.",
    gap: "Reacts to events rather than shaping them.",
    grow: [ex("Look three moves ahead", "Take one decision and write what happens next, then next after that, then who is affected.", 20), ex("Protected thinking time", "Block 45 minutes a week with no meetings to think about one question.", 45)],
    temper: [ex("Conclusion first", "Give your recommendation in one sentence, then the reasoning if asked.", 10), ex("Set the stopping point", "Decide in advance how much analysis is enough for a given decision.", 10)],
    ask: ["Where is your thinking ahead of the people around you?", "What are you not seeing because you are busy?", "Which decision needs less analysis and more commitment?"],
  },
  "creativity-innovation": {
    gift: "Brings new ideas and fresh ways of looking at problems.",
    strain: "Ideas arrive faster than they can be carried out, or others cannot follow.",
    gap: "Sticks to what is familiar and misses options.",
    grow: [ex("Ten options", "For one problem, list ten ways to solve it before you pick one. The last three must be odd.", 15), ex("Borrow from outside", "Ask how another industry or team would solve your problem.", 15)],
    temper: [ex("First step and owner", "For each idea write the first step and who it needs before you share it.", 10), ex("One idea at a time", "Pick the single best idea this month and park the rest in a list.", 10)],
    ask: ["Where do your ideas land well, and where do they not?", "Which idea has been waiting for follow-through?", "What would help others take your ideas on?"],
  },
  "planning-execution": {
    gift: "Organised and reliable: things get finished properly.",
    strain: "Rigid about the plan or over-checking, which slows others.",
    gap: "Good intentions slip and deadlines surprise people.",
    grow: [ex("Weekly top three", "Every Monday choose the three things that matter most and schedule them first.", 10), ex("Close the loop", "End each meeting by writing who does what by when, and send it within the hour.", 10)],
    temper: [ex("Good enough list", "List three tasks where 80 percent is enough and let them go at that.", 10), ex("Plan with slack", "Add 20 percent buffer to one plan and note what that makes possible.", 10)],
    ask: ["What do people rely on you to finish?", "Where does detail get in the way of progress?", "What drops when you are busy?"],
  },
  "adaptability-learning": {
    gift: "Learns quickly and handles change well.",
    strain: "Chases the new before the old has landed.",
    gap: "Change is uncomfortable and old methods hang on.",
    grow: [ex("Weekly learning note", "Each week write one thing you tried, what happened and what you will change.", 10), ex("Try it small", "Choose one change at work and run it as a two-week trial with a clear check at the end.", 20)],
    temper: [ex("Finish before starting", "Before taking on something new, list what you will finish first.", 10), ex("Embed one habit", "Choose one new habit and keep it for six weeks before adding another.", 10)],
    ask: ["What have you learned recently that changed how you work?", "Which change are you resisting, and why?", "What will you keep doing after our sessions end?"],
  },
  "integrity-values": {
    gift: "People know what they stand for and can count on it.",
    strain: "Values are held rigidly or bent when it suits.",
    gap: "It is unclear to others what matters most to them.",
    grow: [ex("Write your three", "Write the three things you will not compromise on and one example of each from your own work.", 20), ex("Check last month", "Look at last month's diary and ask what it says you value.", 15)],
    temper: [ex("Keep small promises", "Make one small promise a day and close it out visibly.", 5), ex("Check the exception", "Before bending a rule, say aloud why this case is different and who it affects.", 5)],
    ask: ["What would you stand firm on, even if it cost you?", "Where do your actions and your values part ways?", "What does a role have to give you for it to feel worthwhile?"],
  },
  "decision-making": {
    gift: "Weighs evidence and people well and decides in time.",
    strain: "Decides too quickly, or holds off until the chance has gone.",
    gap: "Decisions drift and others are left waiting.",
    grow: [ex("Set a deadline", "Pick one open decision, set a date to decide and tell someone.", 5), ex("Decide on 70 percent", "Make one decision with about 70 percent of the information and note how it goes.", 15)],
    temper: [ex("Ask who is affected", "Before deciding, name who it affects and what you will ask them.", 10), ex("Premortem", "Imagine the decision failed in a year. Write the three most likely reasons.", 15)],
    ask: ["How do you decide when it matters?", "What decision are you holding?", "Who should have a say that does not yet?"],
  },
  "coaching-fit": {
    gift: "Knows what helps them work at their best.",
    strain: "Preferences become demands on others.",
    gap: "Others have to guess how to work with them.",
    grow: [ex("My user guide", "Write one page for colleagues: how I work best, what I need, what frustrates me.", 20), ex("Ask for it", "Tell one person this week one thing that would help you work better.", 10)],
    temper: [ex("Flex for them", "Choose one colleague and adapt to how they prefer to work for a week.", 10), ex("Two ways", "For one task, do it your way and then the other way and compare.", 15)],
    ask: ["How do you like to be supported when something is hard?", "What do others misread about how you work?", "What would make our sessions most useful?"],
  },
  "leadership-empowerment": {
    gift: "Gives direction and room, so people grow and deliver.",
    strain: "Controls too closely, or takes over from the team.",
    gap: "People are unsure who decides, or they wait to be told.",
    grow: [ex("Delegate the outcome", "Hand one task over with the result you want and a check-in date, not the method.", 15), ex("Ask, don't solve", "In your next three one-to-ones answer a question with a question.", 15)],
    temper: [ex("Step back", "Hold off from reviewing one piece of work until the owner says it is done.", 10), ex("Share the decision", "Take one decision to the team, say what is fixed and what is open, and let them decide the rest.", 15)],
    ask: ["What do your people need more or less of from you?", "Where do you step in when you could step back?", "Who is ready for more responsibility?"],
  },
  "derailment-risk": {
    gift: "A strength that serves them well in normal conditions.",
    strain: "The same strength overplayed under pressure, costing trust.",
    gap: "A strength that is held in check, perhaps too much.",
    grow: [ex("Name the strength", "Write what this strength does for you and when it is most useful.", 10), ex("Ask what it looks like", "Ask a trusted colleague when they see you at your best on this.", 15)],
    temper: [ex("Spot the early sign", "Write the first sign you are overplaying it and tell one person so they can flag it.", 10), ex("Opposite day", "For one meeting do the opposite of your habit and notice the effect.", 15)],
    ask: ["When does this show up most, and what is behind it?", "What does it cost you or others when it does?", "What would be a first small change?"],
  },
};

/** Bespoke wording for the Hogan HDS, the example in the brief. Each says what it gives, what it costs, what changing looks like. */
export const HDS_TEXT: Record<string, { gift: string; cost: string; shift: string; try: Exercise }> = {
  "Excitable": { gift: "Passion and energy that lift a room.", cost: "Moods can swing, so people brace for the next dip and hold back bad news.", shift: "Steadier reactions, with frustration voiced early and calmly.", try: ex("Rate, then respond", "Rate your reaction from 1 to 10 before answering any setback. Wait until it drops below 6.", 3) },
  "Skeptical": { gift: "A sharp eye for risk and hidden agendas.", cost: "People feel watched or doubted, so they share less.", shift: "Check the facts first, then give the benefit of the doubt.", try: ex("Two innocent explanations", "Before reacting to a worrying signal, write two innocent explanations for it.", 5) },
  "Cautious": { gift: "Careful with risk; rarely caught out.", cost: "Slow answers frustrate partners and others feel unsupported when decisions stall.", shift: "Decide on most of the information and say when you will review.", try: ex("Decision deadline", "Set a date on one open decision and tell someone what it is.", 5) },
  "Reserved": { gift: "Calm, self-contained and steady in a crisis.", cost: "Others read distance as lack of interest and stop bringing things to you.", shift: "Visible interest through short, regular check-ins.", try: ex("Two catch-ups a week", "Schedule a ten-minute no-agenda chat with two people each week.", 20) },
  "Leisurely": { gift: "Easy-going and hard to rattle.", cost: "Quiet resistance leaves people unsure where they stand.", shift: "Saying 'not now' or 'no' openly and kindly.", try: ex("Say it in the moment", "When you disagree with a request this week, say so there and then, kindly and clearly.", 5) },
  "Bold": { gift: "Confidence that others will follow.", cost: "Others feel talked over, so they stop offering ideas or challenge.", shift: "Confidence with room for others: asking before telling.", try: ex("Two views first", "In your next meeting ask for two views before you give yours.", 5) },
  "Mischievous": { gift: "Charm, comfort with risk and quick thinking.", cost: "Promises can feel loose, so trust builds slowly.", shift: "Small commitments kept in plain sight.", try: ex("One promise a day", "Make one small promise a day and close it out visibly.", 5) },
  "Colorful": { gift: "Lively, memorable and full of energy.", cost: "Others struggle to get airtime or be heard.", shift: "The same energy, shared with the room.", try: ex("Airtime count", "In your next meeting count how often you speak against others and aim for balance.", 10) },
  "Imaginative": { gift: "Original ideas and a fresh angle.", cost: "Others struggle to follow, or feel direction keeps changing.", shift: "Ideas tied to a clear next step.", try: ex("First step and owner", "For each idea you share, write the first step and who it needs.", 10) },
  "Diligent": { gift: "High standards and thoroughness.", cost: "People feel checked up on, so they hold back their own judgement.", shift: "Setting the standard once, then trusting.", try: ex("Delegate the outcome", "Delegate one task with the result you want only, and no review until it is done.", 15) },
  "Dutiful": { gift: "Loyal, helpful and dependable.", cost: "Disagreement stays unspoken, so things look smooth but lack honesty.", shift: "A candid view given early and kindly.", try: ex("Say the unsaid", "Share one view this week that you would normally keep to yourself.", 10) },
};
