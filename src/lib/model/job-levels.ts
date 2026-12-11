/**
 * Job level and the everyday moments that go with it. Used to make examples, questions and commitments specific to
 * the coachee ("in your weekly team meeting") instead of generic. Level is a fixed list so the AI can be given it
 * without leaking anything; the free-text job title is added only if it passes the leak check.
 */
export type JobLevel = { id: string; name: string; moments: string[]; people: string[] };

export const JOB_LEVELS: JobLevel[] = [
  { id: "ic", name: "Individual contributor", moments: ["your next stand-up or team catch-up", "a review of your work with your manager", "a handover or hand-off to a colleague", "a call with a customer or stakeholder"], people: ["your manager", "a close colleague", "a customer or stakeholder"] },
  { id: "lead", name: "Team leader / supervisor", moments: ["your daily team huddle", "a one-to-one with someone in your team", "handing out work for the week", "something going wrong on your shift or in your team"], people: ["someone in your team", "your manager", "a peer team leader"] },
  { id: "manager", name: "Manager", moments: ["your weekly team meeting", "a performance or feedback conversation", "a disagreement with a peer manager", "a request to your own boss for resources"], people: ["a direct report", "a peer manager", "your boss"] },
  { id: "senior-manager", name: "Senior manager", moments: ["your leadership team meeting", "a conversation with a manager who reports to you", "a negotiation with another function", "presenting to your director"], people: ["a manager who reports to you", "a peer in another function", "your director"] },
  { id: "director", name: "Director / head of function", moments: ["your management team meeting", "a budget or priorities discussion with the executive team", "a hard conversation with a senior manager", "an all-hands or town hall"], people: ["a member of your management team", "another director", "the executive you report to"] },
  { id: "vp", name: "VP / senior director", moments: ["the executive committee meeting", "a strategy session with your directors", "a stakeholder negotiation across business units", "a conversation with the CEO or your board contact"], people: ["a director who reports to you", "a fellow VP", "the CEO or your board contact"] },
  { id: "c-suite", name: "C-suite / executive", moments: ["the board or executive committee meeting", "a one-to-one with a member of your executive team", "a town hall or investor conversation", "a decision that others will find hard to hear"], people: ["a member of your executive team", "a board member", "the wider organisation"] },
  { id: "owner", name: "Founder / business owner", moments: ["a conversation with your first hires or key people", "a client or investor meeting", "a decision about money or direction", "a time you step back from doing it yourself"], people: ["a key employee", "a client or investor", "a partner or co-founder"] },
];

export const getJobLevel = (id: string | null | undefined) => JOB_LEVELS.find((l) => l.id === id) ?? null;

/** "As a senior manager (Head of Talent)" style phrase, used in prompts and headings. */
export function roleLabel(level: string | null | undefined, title: string | null | undefined): string | null {
  const l = getJobLevel(level);
  if (l && title) return `${l.name.toLowerCase()}, ${title}`;
  return l ? l.name.toLowerCase() : title || null;
}
