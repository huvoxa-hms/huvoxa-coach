/** DiSC (4 styles, 8 priorities), Insights (4 colours, conscious and less conscious), Birkman (4 views, 9 components x3, 10 interests), FIRO-B, Belbin, TKI, Enneagram. Original wording. */
const DISC = `
@disc stable
# Dominance | Results, speed and control: direct, decisive, competitive. | Pushes for results and takes charge. Under pressure can steamroll and over-direct. | Cooperative and reflective. May hold back from taking charge. | ~
## Results | Priority on outcomes and bottom line. | Impatient with anything that does not move the result. | Less focused on the bottom line.
## Challenge | Priority on competing, questioning and winning. | Pushes back, tests, argues. | Avoids head-on argument.
# Influence | Enthusiasm, people and ideas: lively, optimistic, persuasive. | Energises and persuades. Under pressure can talk too much and skip detail. | Quiet and measured. May under-sell ideas. | ~
## Action | Priority on moving fast and trying things. | Jumps in and keeps things moving. | Deliberate and slow to start.
## Enthusiasm | Priority on energy, optimism and recognition. | Lifts mood. May gloss over problems. | Reserved. Less visible energy.
# Steadiness | Stability, support and patience: calm, loyal, agreeable. | Dependable and steady. Under pressure can avoid conflict and resist change. | Restless and ready for change. May seem impatient with routine. | ~
## Collaboration | Priority on working together and consensus. | Builds consensus. May slow decisions. | Works independently.
## Support | Priority on helping and being considerate. | Looks after others. May overextend. | Less inclined to put others' needs first.
# Conscientiousness | Accuracy, quality and logic: careful, analytical, reserved. | Precise and careful. Under pressure can over-analyse and withhold. | Relaxed about detail. May skip checks. | ~
## Stability | Priority on predictability and calm. | Prefers steady, planned conditions. | Comfortable with change and ambiguity.
## Accuracy | Priority on being right and thorough. | Checks everything. May delay delivery. | Moves on with less checking.
`;

const INSIGHTS = `
@insights stable
# Fiery Red | Conscious energy for drive, results and speed. | Direct, focused and competitive. Under pressure becomes demanding. | Less drawn to pushing and competing. | ~
## Fiery Red (less conscious) | Red energy used without much awareness, often under stress. | Others see forcefulness the person does not notice. | Little hidden red energy. | ~
# Sunshine Yellow | Conscious energy for people, ideas and enthusiasm. | Sociable, persuasive and optimistic. Under pressure becomes scattered or talkative. | Less demonstrative and more private. | ~
## Sunshine Yellow (less conscious) | Yellow energy used without much awareness. | Others see enthusiasm or restlessness the person does not notice. | Little hidden yellow energy. | ~
# Earth Green | Conscious energy for care, patience and harmony. | Supportive, steady and loyal. Under pressure avoids conflict and holds back. | Less patient and less focused on harmony. | ~
## Earth Green (less conscious) | Green energy used without much awareness. | Others see accommodation or stubbornness the person does not notice. | Little hidden green energy. | ~
# Cool Blue | Conscious energy for accuracy, analysis and quality. | Careful, logical and precise. Under pressure becomes critical or withdrawn. | Less drawn to detail and analysis. | ~
## Cool Blue (less conscious) | Blue energy used without much awareness. | Others see coolness or criticism the person does not notice. | Little hidden blue energy. | ~
`;

type Comp = [string, string, string, string, string, string, string, string, string];
// name, alias, usual high, usual low, need high, need low, stress, about
const COMPS: Comp[] = [
  ["Social Energy", "Acceptance", "Seeks company and group activity.", "Prefers one-to-one and quiet settings.", "Needs plenty of contact with people.", "Needs time alone and small groups.", "Withdraws from groups, or overdoes company.", "how much group contact feels natural", ""],
  ["Physical Energy", "Activity", "Moves fast and acts quickly.", "Steady, deliberate pace.", "Needs freedom to move at a quick pace.", "Needs time and a steady pace.", "Frustrated by rush or by being held back.", "preferred pace of action", ""],
  ["Emotional Energy", "Empathy", "Open about feelings and expressive.", "Matter-of-fact. Keeps feelings private.", "Needs warmth and emotional openness around them.", "Needs facts, not feelings, to be central.", "Becomes intense, or cold and distant.", "comfort with showing and sharing emotion", ""],
  ["Self-Consciousness", "Esteem", "Careful about how they come across.", "Blunt and speaks without filtering.", "Needs tact and recognition of their sensitivity.", "Needs straight talk without fuss.", "Takes it personally, or turns sharp.", "sensitivity in how they speak and are spoken to", ""],
  ["Assertiveness", "Authority", "Speaks up and presses their view.", "Listens and goes along.", "Needs room to state their view forcefully.", "Needs a calm, non-confrontational setting.", "Pushes harder, or gives in.", "how strongly they press a point of view", ""],
  ["Insistence", "Structure", "Follows plans, detail and routine.", "Flexible and improvises.", "Needs clear structure and routine.", "Needs flexibility and freedom from detail.", "Rigid and fussy, or scattered.", "approach to detail, routine and follow-through", ""],
  ["Incentives", "Advantage", "Driven by personal reward.", "Shares reward with the group.", "Needs a personal payoff and recognition.", "Needs shared goals and group credit.", "Self-serving, or self-sacrificing.", "pull toward personal reward or shared reward", ""],
  ["Restlessness", "Challenge", "Wants change and variety.", "Settled and focused on one thing.", "Needs variety, change and new challenge.", "Needs stability and a clear focus.", "Bored and edgy, or stuck.", "appetite for change and challenge", ""],
  ["Thought", "Freedom", "Weighs decisions carefully and at length.", "Decides quickly and by instinct.", "Needs time and information to think.", "Needs speed and room to act on instinct.", "Over-analyses, or acts rashly.", "how decisions and change are approached", ""],
];
const BIRKMAN = `
@birkman stable
# Interests | What kinds of work activity energise them (not skill, motivation). | Strong pull to these activities. | Prefers to avoid these activities. | ~
## Outdoor | Work in the outdoors, with plants, animals or the land. | Energised by outdoor and hands-on work. | Prefers indoor settings.
## Scientific | Research, analysis, intellectual curiosity. | Enjoys investigating and experimenting. | Less drawn to research.
## Technical | Building, repairing and working with systems and tools. | Enjoys how things are made and work. | Less drawn to technical work.
## Persuasive | Influencing, selling and negotiating. | Enjoys winning people over. | Prefers not to sell or persuade.
## Social Service | Helping, teaching and serving others. | Energised by helping people. | Less drawn to service roles.
## Artistic | Visual design and creative arts. | Enjoys design and visual creation. | Less drawn to visual art.
## Literary | Reading, writing and language. | Enjoys words, writing and reading. | Prefers other forms of expression.
## Musical | Music and sound. | Energised by music. | Less drawn to music.
## Administrative | Organising, record-keeping and process. | Enjoys order and systems. | Prefers not to do routine admin.
## Numerical | Numbers, data and calculation. | Enjoys working with numbers. | Prefers to avoid number work.
# Usual Behavior | How they come across when their needs are met: their effective, visible style. | The visible style is strong in these components. | The visible style is quiet in these components. | ~
${COMPS.map((c) => `## ${c[0]} | Usual style for ${c[7]} (${c[1]}). | ${c[2]} | ${c[3]}`).join("\n")}
# Needs | What they need from others and their surroundings to be at their best (often invisible). | Strong need in these components. | Light need in these components. | ~
${COMPS.map((c) => `## ${c[0]} (need) | What they need for ${c[7]} (${c[1]}). | ${c[4]} | ${c[5]}`).join("\n")}
# Stress Behavior | How they behave when needs are not met: the frustrated, less effective style. | Stress shows strongly in these components. | Stress shows little in these components. | !
${COMPS.map((c) => `## ${c[0]} (stress) | Under strain, ${c[7]} (${c[1]}). | ${c[6]} | Little visible change under strain.`).join("\n")}
`;

const FIRO = `
@firo-b stable
# Expressed Inclusion | How much they reach out to include others and join in. | Initiates contact and invites people in. | Waits to be asked. Less likely to start contact. | ~
# Wanted Inclusion | How much they want others to include them. | Wants to be invited and part of the group. Feels left out if not. | Comfortable on their own. Does not need an invitation. | ~
# Expressed Control | How much they take charge and direct others. | Steps forward, directs and decides for the group. | Leaves control to others. May hold back. | ~
# Wanted Control | How much they want others to direct them. | Likes clear direction and structure from others. | Wants freedom and dislikes being told what to do. | ~
# Expressed Affection | How warmly and personally they treat others. | Builds close personal links. Shares feelings. | Keeps relationships professional and light. | ~
# Wanted Affection | How much warmth and closeness they want from others. | Wants close, warm relationships. | Prefers distance and privacy. | ~
`;

const BELBIN = `
@belbin stable
# Plant | Creative, solves problems in unconventional ways. | Ideas and original thinking. May ignore detail and practicalities. | Not a natural source of new ideas. | +
# Resource Investigator | Outgoing, explores opportunities and builds contacts. | Brings outside contacts and ideas. May lose interest after the start. | Less natural at networking. | +
# Co-ordinator | Clarifies goals, delegates well, draws out others. | Guides the team and uses its talents. May over-delegate. | Less natural as the team's chair. | +
# Shaper | Challenging, dynamic, thrives under pressure. | Drive and push to get moving. May provoke others. | Less inclined to push the team. | +
# Monitor Evaluator | Sober, strategic and accurate in judgement. | Sees all options and judges well. May be slow and detached. | Judges less critically. | +
# Teamworker | Cooperative, diplomatic, smooths friction. | Listens, builds, avoids friction. May avoid hard calls. | Less focused on harmony. | +
# Implementer | Practical and efficient, turns ideas into action. | Reliable, organised, gets it done. May resist change. | Less natural at turning plans into routine. | +
# Completer Finisher | Painstaking, conscientious, finishes on time. | Polishes and catches errors. May worry and not delegate. | Less natural at detailed finishing. | +
# Specialist | Single-minded, dedicated, brings deep knowledge. | Deep expertise. May stay narrow. | Less of a deep specialist. | +
`;

const TKI = `
@tki trainable
# Competing | Assertive and uncooperative: pursuing own concerns at the other's expense. | Stands firm and wins when it matters. Overused, others feel pushed aside. | Rarely pushes a position. May lose out when firmness is needed. | ~
# Collaborating | Assertive and cooperative: working with the other to find a solution that meets both. | Finds solutions that satisfy both sides. Takes time and energy. | Rarely digs into both sides' concerns. May settle too early. | +
# Compromising | Moderately assertive and cooperative: meeting in the middle. | Quick, fair-looking settlements. May leave value on the table. | Less willing to split the difference. | ~
# Avoiding | Unassertive and uncooperative: stepping aside from the conflict. | Keeps out of unproductive fights. Overused, issues go unresolved. | Rarely sidesteps. Faces issues head-on. | !
# Accommodating | Unassertive and cooperative: giving way to the other. | Keeps the peace and builds goodwill. Overused, own needs go unmet. | Rarely gives way. May seem inflexible. | ~
`;

const ENNEAGRAM = `
@enneagram stable
# Type 1 Reformer | Principled and purposeful. Wants to be right and do right. | Responsible and fair. Under pressure becomes critical of self and others. | Less driven by getting everything right. | ~
# Type 2 Helper | Caring and generous. Wants to be needed. | Supportive and warm. Under pressure becomes people-pleasing or resentful. | Less driven by being needed. | ~
# Type 3 Achiever | Driven and image-aware. Wants to succeed. | Adaptable and ambitious. Under pressure over-works or hides weakness. | Less driven by success and image. | ~
# Type 4 Individualist | Expressive and sensitive. Wants to be unique and authentic. | Creative and deep. Under pressure becomes withdrawn or moody. | Less drawn to uniqueness and depth of feeling. | ~
# Type 5 Investigator | Perceptive and private. Wants to understand. | Insightful and independent. Under pressure withdraws and hoards time and knowledge. | Less driven by knowledge and privacy. | ~
# Type 6 Loyalist | Committed and watchful. Wants security. | Loyal and prepared. Under pressure becomes anxious or doubting. | Less driven by security and doubt. | ~
# Type 7 Enthusiast | Spontaneous and versatile. Wants freedom and variety. | Optimistic and quick. Under pressure scatters and avoids discomfort. | Less driven by novelty and options. | ~
# Type 8 Challenger | Powerful and decisive. Wants control and strength. | Protective and direct. Under pressure dominates or hides softness. | Less driven by control and strength. | ~
# Type 9 Peacemaker | Easygoing and receptive. Wants peace and harmony. | Steady and accepting. Under pressure goes along and goes quiet. | Less driven by peace and harmony. | ~
`;

export const STYLES_DATA = DISC + INSIGHTS + BIRKMAN + FIRO + BELBIN + TKI + ENNEAGRAM;
