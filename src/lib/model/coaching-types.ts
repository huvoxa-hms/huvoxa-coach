/**
 * Coaching types: what the engagement is about (the model in coaching-models.ts is how a session is run).
 * Wording is original. Each type lists typical focus areas, the questionnaire that fits best to start, and
 * first-session questions. These are guidelines for a coach, not a method that guarantees an outcome.
 */
export type CoachingType = {
  id: string; name: string; summary: string; typicalFocus: string[]; startWith: string[]; firstSession: string[]; watchFor: string;
};

export const COACHING_TYPES: CoachingType[] = [
  { id: "leadership", name: "Leadership coaching", summary: "A leader wants to change how they lead: presence, influence, delegation, decisions.",
    typicalFocus: ["Moving from doing to leading", "Influence without authority", "Delegation and trust", "Giving hard feedback", "Decision quality under pressure"],
    startWith: ["needs-analysis", "working-style"],
    firstSession: ["What do you want to be known for as a leader?", "Where do people around you get less of you than they need?", "What are you protecting by doing it yourself?"],
    watchFor: "A leader who wants the team fixed. Bring it back to what the coachee does." },
  { id: "executive", name: "Executive coaching", summary: "Senior leaders with a sponsor (HR, CEO, board) and organisational stakes.",
    typicalFocus: ["Strategic presence", "Stakeholder influence", "Leading through change", "Succession and legacy", "Isolation at the top"],
    startWith: ["needs-analysis", "energy-check"],
    firstSession: ["Who else has a stake in this working, and what do they want?", "What can you only say in this room?", "What would you do if you were not worried about how it looks?"],
    watchFor: "Three-way contracting: agree in writing what the sponsor will and will not see." },
  { id: "performance", name: "Performance coaching", summary: "A specific gap between results and expectations, usually on a clock.",
    typicalFocus: ["A named performance gap", "Habits and routines", "Prioritising and focus", "Feedback received and not used", "A new role's first 90 days"],
    startWith: ["change-readiness", "needs-analysis"],
    firstSession: ["What exactly is the gap, as others describe it?", "What have you tried so far?", "What would one visible improvement in four weeks be?"],
    watchFor: "Coaching is not a disciplinary route. If performance is a conduct or capability matter, say so and involve the right person." },
  { id: "career", name: "Career and transition coaching", summary: "A choice or change of direction: promotion, move, new role, leaving.",
    typicalFocus: ["What matters now", "Options and trade-offs", "Strengths and story", "Readiness for a move", "Handling the in-between"],
    startWith: ["needs-analysis", "change-readiness"],
    firstSession: ["What is pulling you, and what is pushing you?", "If this works out, what does an ordinary Tuesday look like?", "What would you regret not trying?"],
    watchFor: "Coachees decide for themselves. Do not steer toward the option you would take." },
  { id: "team", name: "Team coaching", summary: "A team works on how it works together. Needs contracting with the whole team.",
    typicalFocus: ["Purpose and priorities", "Trust and conflict", "Roles and decisions", "Meetings and rhythm", "Handling a change together"],
    startWith: ["working-style", "needs-analysis"],
    firstSession: ["What would this team do differently if it were at its best?", "What do we avoid talking about?", "What does each of us need from the others?"],
    watchFor: "Confidentiality inside the team. Agree up front what leaves the room." },
  { id: "new-leader", name: "New-role onboarding", summary: "Support during the first months of a new role or promotion.",
    typicalFocus: ["Building relationships", "Early wins", "Reading the culture", "Letting go of the old role", "Setting expectations"],
    startWith: ["needs-analysis", "energy-check"],
    firstSession: ["What does success look like at ninety days, in your manager's words?", "Who do you need on your side?", "What from your old role are you still holding?"],
    watchFor: "Overload. Check energy early; a new role can hide strain." },
  { id: "resilience", name: "Resilience and workload coaching", summary: "Sustaining performance under strain. Coaching only, not treatment.",
    typicalFocus: ["Boundaries and saying no", "Recovery habits", "Energy management", "Perfectionism at work", "Re-prioritising"],
    startWith: ["energy-check", "needs-analysis"],
    firstSession: ["What is taking the most from you right now?", "What is one thing you could stop this month?", "What do you do when you are at your best?"],
    watchFor: "Signs of a clinical problem (persistent low mood, panic, thoughts of self-harm). Stop coaching on it and refer, following your duty of care." },
];

export const getType = (id: string | null | undefined) => COACHING_TYPES.find((t) => t.id === id) ?? null;

/** ICF core competency areas, summarised in our own words for orientation only. */
export const COMPETENCY_AREAS = [
  { name: "Foundation", points: ["Show ethical practice and keep the coachee's data safe", "Hold a coaching mindset: curious, open, client-centred"] },
  { name: "Setting up", points: ["Agree the contract: purpose, boundaries, confidentiality, who sees what", "Build trust and a safe space; be fully present"] },
  { name: "Communicating", points: ["Listen for what is said and not said", "Evoke awareness: questions, reflection, silence, challenge"] },
  { name: "Growth", points: ["Help the coachee turn insight into action they own", "Support progress and accountability between sessions"] },
];

export const SESSION_FLOW = [
  { step: "Before", detail: "Review last session's commitments, the latest questionnaire results and the briefing. Pick one thing you will aim for as the coach." },
  { step: "Open (5 min)", detail: "Check in, confirm consent and what is recorded, ask what the coachee wants from today." },
  { step: "Explore (20 min)", detail: "Reality, patterns, what is at stake. Listen more than you speak. Reflect before you ask." },
  { step: "Shift (15 min)", detail: "Options, a new view, a small experiment with an if-then plan and a fallback." },
  { step: "Close (5 min)", detail: "Summarise in the coachee's words, agree the commitment, ask what they will take away." },
  { step: "After", detail: "Debrief within 24 hours: layers covered, missed opportunities, goal quality, one thing you will do differently." },
];

export const BOUNDARIES = [
  "Coaching is forward-looking and the coachee decides. Mentoring advises from experience. Therapy treats clinical conditions. Say which one you are doing.",
  "Refer, do not coach, when you hear signs of clinical depression, anxiety disorders, trauma, addiction or risk of harm to self or others.",
  "Agree confidentiality in writing, including what a sponsor sees. Never share session content without the coachee's consent.",
  "Record only with consent given before the recording starts. The coachee can withdraw it at any time.",
  "Do not coach where you have a conflict of interest, or outside your competence. Say so and refer.",
  "Questionnaires here are conversation starters, not tests. Never use them to select, rank, promote or dismiss anyone.",
];
