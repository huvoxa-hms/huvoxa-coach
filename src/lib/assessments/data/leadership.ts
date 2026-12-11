/** CliftonStrengths (4 domains, 34 themes), Leadership Circle Profile (2 summaries, 8 areas, 29 dimensions), Korn Ferry Leadership Architect (4 factors, 38 competencies). Original wording. */
type T = [string, string, string];
const CLIFTON_LOW = "Lower in the order: not a natural talent. Borrow it from a partner or use it on purpose when needed.";
const CF: Record<string, T[]> = {
  "Executing": [
    ["Achiever", "A steady need to be productive and tick things off.", "Works hard and gets a lot done. May struggle to rest."],
    ["Arranger", "Organising people and resources into the best fit.", "Juggles many moving parts well. May reshuffle too often."],
    ["Belief", "Core values that guide choices and give life meaning.", "Purposeful and consistent. May be rigid when values are tested."],
    ["Consistency", "Treating everyone by the same rules and fair play.", "Fair and predictable. May resist exceptions."],
    ["Deliberative", "Careful, cautious decisions that weigh the risk.", "Sees the risk before others. May slow decisions."],
    ["Discipline", "Routine, structure and order.", "Reliable and organised. May dislike disruption."],
    ["Focus", "Setting a direction and keeping on it.", "Keeps priorities clear. May dismiss useful detours."],
    ["Responsibility", "Taking ownership and following through.", "Dependable. May take on too much."],
    ["Restorative", "Skill at solving problems and fixing what is broken.", "Strong at diagnosing and repairing. May focus on faults."],
  ],
  "Influencing": [
    ["Activator", "Turning thought into action now.", "Gets things moving. May start before ready."],
    ["Command", "Presence and willingness to take charge.", "Decisive in conflict. May seem forceful."],
    ["Communication", "Putting ideas into words that engage people.", "Explains and tells stories well. May talk more than listen."],
    ["Competition", "Measuring against others and wanting to win.", "Lifts performance when there is a scoreboard. May dislike losing."],
    ["Maximizer", "Turning strength into excellence.", "Raises good to great. May neglect weak spots."],
    ["Self-Assurance", "Inner confidence in own judgement.", "Steady under doubt. May seem certain too early."],
    ["Significance", "Wanting to be seen as important and making an impact.", "Aims high and wants to be credible. May crave recognition."],
    ["Woo", "Winning others over and meeting new people.", "Quickly builds rapport. May stay on the surface."],
  ],
  "Relationship Building": [
    ["Adaptability", "Going with the flow and living in the moment.", "Calm when plans change. May resist long-term plans."],
    ["Connectedness", "Belief that everything and everyone is linked.", "Sees the bigger picture of people. May seem vague."],
    ["Developer", "Seeing and growing the potential in others.", "Gets satisfaction from others' progress. May over-invest."],
    ["Empathy", "Sensing others' feelings as if they were your own.", "Reads the room. May absorb others' emotions."],
    ["Harmony", "Looking for agreement and avoiding conflict.", "Finds common ground. May avoid necessary conflict."],
    ["Includer", "Wanting everyone to feel part of the group.", "Welcomes newcomers. May spread attention thin."],
    ["Individualization", "Seeing what makes each person unique.", "Tailors approach to each person. May struggle with standard rules."],
    ["Positivity", "Contagious enthusiasm and optimism.", "Lifts the mood. May underplay problems."],
    ["Relator", "Deep, genuine relationships with close people.", "Builds trust over time. May keep circles small."],
  ],
  "Strategic Thinking": [
    ["Analytical", "Searching for reasons and proof.", "Tests data and logic. May demand proof too often."],
    ["Context", "Understanding the present by studying the past.", "Learns from history. May look back too much."],
    ["Futuristic", "Inspired by what could be.", "Paints a picture of the future. May ignore the present."],
    ["Ideation", "Fascination with ideas and connections.", "Generates novel ideas. May scatter focus."],
    ["Input", "A craving to collect information and things.", "Resourceful with information. May hoard."],
    ["Intellection", "Enjoyment of thinking and mental activity.", "Thoughtful and reflective. May withdraw to think."],
    ["Learner", "Love of learning and the process of improvement.", "Keeps growing. May focus on process over outcome."],
    ["Strategic", "Seeing patterns and choosing the best path.", "Spots options quickly. May seem to skip steps."],
  ],
};
const CLIFTON = "@cliftonstrengths slow\n" + Object.entries(CF).map(([d, ts]) => `# ${d} | The ${d.toLowerCase()} domain of strengths. | Several themes here sit near the top: this is a natural way of working. | ${CLIFTON_LOW} | +\n` + ts.map(([n, a, h]) => `## ${n} | ${a} | ${h} | ${CLIFTON_LOW} | +`).join("\n")).join("\n");

const LCP = `
@lcp trainable
# Creative Competencies | Behaviours that raise results, relationships and purpose. | A broad, strong leadership repertoire. | Several of these behaviours are not yet strong. | +
## Relating | How well they connect with and bring out the best in people. | People feel valued and well led. | People may feel less connected. | +
### Caring Connection | Shows concern and builds trust. | People feel cared about. | People feel less cared about.
### Fostering Team Play | Builds teams that work together. | Team members collaborate. | Team works in silos.
### Collaborator | Works across boundaries. | Partners readily across groups. | Works more alone or in own area.
### Mentoring and Developing | Grows others. | Invests in others' development. | Does not make time to develop others.
### Interpersonal Intelligence | Reads and handles people well. | Skilled in tough interpersonal situations. | Misreads people or avoids hard dynamics.
## Self-Awareness | How well they know and manage themselves. | Reflective and grounded. | Less reflective. | +
### Selfless Leader | Puts purpose above ego. | Humble, serves the purpose. | Ego and status shape choices.
### Balance | Keeps life and work in healthy balance. | Sustainable and calm. | Work crowds out the rest.
### Composure | Stays calm under pressure. | Steadying presence. | Pressure shows on others.
### Personal Learner | Keeps learning and seeking feedback. | Open to feedback and growth. | Less seeking of feedback.
## Authenticity | Honest, courageous leadership. | Others trust their word. | Others may doubt consistency. | +
### Integrity | Acts on principles and keeps commitments. | Trusted to do what they say. | Gaps between words and actions.
### Courageous Authenticity | Says the hard thing and takes a stand. | Speaks up and takes a stand. | Holds back on hard truths.
## Systems Awareness | Awareness of the wider system they lead within. | Considers the whole system and community. | Focuses narrowly. | +
### Community Concern | Cares about the wider community. | Considers impact beyond their team. | Narrower view of impact.
### Sustainable Productivity | Delivers in ways that last. | Builds results that last without burning people out. | Short-term results at a cost.
### Systems Thinker | Sees the whole system and connections. | Anticipates ripple effects. | Fixes parts, not the system.
## Achieving | How they set direction and deliver. | Clear direction and results. | Direction or delivery less clear. | +
### Strategic Focus | Clear on priorities and strategy. | Aligns the team to what matters. | Priorities spread thin.
### Purposeful and Visionary | Inspires through vision and purpose. | Others find purpose in the work. | Less inspiring about the why.
### Achieves Results | Delivers high-quality results. | Reliably delivers. | Results less consistent.
### Decisiveness | Decides and acts. | Decides with confidence. | Slow or hesitant to decide.
# Reactive Tendencies | Self-protecting styles that limit effectiveness, especially under pressure. | Self-protective habits are strong and cost trust and results. | Reactive habits are light. | !
## Controlling | Gaining security by control and achievement. | Pushes to control people and outcomes. | Lets go of control readily. | !
### Perfect | Gains worth through flawless work. | Drives for flawless results and wears people down. | Accepts good enough.
### Driven | Gains worth through relentless output. | Always pushing and working. | Paced and sustainable.
### Ambition | Gains worth through status and advancement. | Focused on rank, visibility and getting ahead. | Less focused on advancement.
### Autocratic | Gains security by directing others. | Decides alone and tells others. | Shares decisions.
## Protecting | Gaining security by keeping distance and being right. | Guards against exposure. | Open and exposed to others. | !
### Arrogance | Gains worth by seeming superior. | Seen as superior and dismissive. | Humble about their standing.
### Critical | Gains worth by finding fault. | Sharp with criticism, withholds praise. | Slow to criticise.
### Distance | Gains security by staying detached. | Reserved and remote, others cannot reach them. | Engaged and approachable.
## Complying | Gaining security by pleasing and fitting in. | Defers to avoid disapproval. | Holds a firm line when others disagree. | !
### Conservative | Gains security by following rules and tradition. | Cautious and slow to challenge. | Open to challenging the rules.
### Pleasing | Gains worth by being liked. | Seeks approval, avoids conflict. | Comfortable disappointing others.
### Belonging | Gains worth by fitting the group. | Conforms to stay part of the group. | Comfortable standing out.
### Passive | Gains security by staying low. | Holds back and avoids using personal power. | Uses power and voice.
`;

const KF = `
@korn-ferry trainable
# Thought | How they think about the business and problems. | Strong strategic and analytical thinking. | Thinking competencies are an area to build. | +
## Business insight | Uses knowledge of business and market to advance goals. | Brings commercial judgement. | Less commercial grounding.
## Manages complexity | Makes sense of large, conflicting information. | Untangles complicated problems. | Struggles when information is dense.
## Customer focus | Builds customer relationships and customer-centred solutions. | Puts the customer first. | Less attuned to customer needs.
## Decision quality | Makes good, timely decisions. | Sound, timely decisions. | Decisions late or less sound.
## Financial acumen | Reads key financial indicators. | Uses numbers to decide well. | Less confident with financial data.
## Global perspective | Takes a broad, global view. | Sees beyond own market. | Narrower, local focus.
## Cultivates innovation | Creates new and better ways. | Brings fresh solutions. | Sticks with current ways.
## Balances stakeholders | Anticipates and balances multiple stakeholders' needs. | Weighs competing interests well. | Favours one group's needs.
## Strategic mindset | Looks ahead and turns possibilities into strategy. | Sees where things are heading. | Focused on the present.
## Tech savvy | Anticipates and adopts useful technology. | Uses digital tools and trends well. | Slower to adopt new technology.
# Results | How they deliver outcomes. | Strong execution and accountability. | Results competencies are an area to build. | +
## Ensures accountability | Holds self and others to commitments. | Follows through and holds others to account. | Commitments slip without follow-up.
## Action oriented | Takes on challenges with urgency and energy. | Moves with energy and pace. | Slower to act.
## Directs work | Gives direction, delegates and clears obstacles. | Clear direction and good delegation. | Direction or delegation less clear.
## Plans and aligns | Plans and prioritises work toward goals. | Well-planned and well-aligned work. | Plans and priorities drift.
## Resourcefulness | Secures and uses resources efficiently. | Gets more from less. | Struggles to find and use resources.
## Drives results | Delivers results even in tough conditions. | Delivers under pressure. | Results suffer under tough conditions.
## Optimizes work processes | Improves processes continually. | Streamlines how work gets done. | Accepts current process.
# People | How they work with and lead others. | Strong at building, leading and influencing others. | People competencies are an area to build. | +
## Attracts top talent | Attracts and selects the best people. | Builds strong teams from the start. | Hiring and selection less strong.
## Collaborates | Builds partnerships to meet shared goals. | Works well across groups. | Works more alone or in silos.
## Communicates effectively | Clear communication tailored to the audience. | Gets the message across clearly. | Messages less clear or less tailored.
## Manages conflict | Handles conflict well with little disruption. | Resolves tension constructively. | Conflict lingers or is avoided.
## Develops talent | Helps people grow toward their goals. | Invests in people's growth. | Less time for others' development.
## Values differences | Recognises the value of different perspectives. | Draws on different views. | Prefers familiar views.
## Drives engagement | Creates a climate where people do their best. | Others are motivated and committed. | Others may be less engaged.
## Interpersonal savvy | Relates comfortably with diverse people. | At ease with many kinds of people. | Less at ease with some people.
## Builds networks | Builds relationships inside and outside the organisation. | Strong network to draw on. | Narrow network.
## Organizational savvy | Navigates policies, processes and politics. | Gets things done through the organisation. | Stalls in the organisation's politics.
## Persuades | Uses compelling arguments to win support. | Wins support and commitment. | Finds it hard to bring others along.
## Builds effective teams | Builds strong, diverse teams. | Teams perform well together. | Team performance uneven.
## Drives vision and purpose | Paints a compelling vision. | People can see and want the future. | The vision is less compelling.
# Self | How they manage and develop themselves. | Strong self-awareness and resilience. | Self competencies are an area to build. | +
## Manages ambiguity | Works effectively when the path is unclear. | Comfortable without all the answers. | Uneasy when things are unclear.
## Courage | Addresses difficult issues and says what needs saying. | Speaks up on hard things. | Avoids hard issues.
## Nimble learning | Learns by experimenting, from success and failure. | Learns fast from experience. | Slower to learn from experience.
## Being resilient | Recovers from setbacks. | Bounces back. | Setbacks linger.
## Demonstrates self-awareness | Uses feedback and reflection to know strengths and gaps. | Knows themselves well. | Blind spots remain.
## Self-development | Seeks ways to grow and be challenged. | Keeps developing. | Development takes second place.
## Situational adaptability | Adjusts approach in real time. | Flexes style to the moment. | Uses one approach for every situation.
## Instills trust | Earns confidence through honesty and integrity. | Others trust them. | Trust is not yet strong.
`;

export const LEADERSHIP_DATA = CLIFTON + LCP + KF;
