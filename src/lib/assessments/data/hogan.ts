/** Hogan HDS (11 scales, 33 subscales), HPI (7 scales, 41 subscales, 6 occupational scales), MVPI (10 scales, 5 subscales each). Original wording; names follow Hogan's published names. */
const HDS = `
@hogan-hds trainable
# Excitable | Moods and enthusiasm: quick to energise and quick to be let down. | Passionate, then disappointed. Others learn to read their mood before they speak. | Steady and even. May look as if they lack urgency or passion.
## Volatile | Moody, quick to anger, slow to calm down. | People tread carefully and hold bad news back. | Rarely loses composure under pressure.
## Easily Disappointed | Starts keen, then loses faith in people and projects. | Drops projects and people once the shine fades. | Keeps faith in people and plans through the dull middle.
## No Direction | Lacks firm beliefs or interests and regrets past choices. | Changes course often. Others are unsure what they stand for. | Knows what they want and sticks with it.
# Skeptical | Reading other people's motives: sharp, but quick to expect the worst. | Spots hidden agendas early. Also holds back trust, and people feel watched. | Takes people at face value. May miss warning signs.
## Cynical | Assumes others have hidden, bad motives. | Reads good news as a trick. Discounts praise. | Gives people the benefit of the doubt.
## Mistrusting | Broadly distrusts people and institutions, watches for mistreatment. | Checks up on people and keeps information close. | Trusts easily. Can be caught out.
## Grudges | Will not forgive real or imagined wrongs. | Old slights shape today's decisions and relationships. | Lets things go and moves on.
# Cautious | Risk and exposure: careful, thorough, slow to commit. | Avoids mistakes and surprises. Also delays decisions and stays out of the spotlight. | Willing to act on partial information. May underestimate risk.
## Avoidant | Shuns new people and situations to avoid embarrassment. | Stays inside a small circle. Misses chances to be seen. | Walks into new rooms and situations easily.
## Fearful | Worries about criticism and hesitates to decide alone. | Checks and re-checks. Decisions come late. | Decides without needing cover.
## Unassertive | Does not push for its own ideas, so tends to be overlooked. | Good ideas stay unspoken. Others get the credit. | Puts their own view forward.
# Reserved | Distance from people: composed and tough-skinned, but hard to reach. | Calm in a crisis and unbothered by criticism. Also seems aloof, and gives little feedback. | Open and tuned in to others. Can take things personally.
## Introverted | Prefers private time and working alone. | Thinks alone and shares late. Visible contribution suffers. | Gets energy from being around others.
## Unsocial | Keeps others at a distance and stays detached. | Colleagues do not know them, so trust builds slowly. | Easy to approach. Builds contacts without effort.
## Tough | Indifferent to others' feelings, focused on the task over the people. | Fast and fair on facts, but people feel unseen. | Tuned in to feelings. May soften hard messages too much.
# Leisurely | Cooperation on the surface, private resistance underneath. | Pleasant and agreeable, but quietly drags feet when pushed or ignored. | Open about disagreement. Does what is asked or says so.
## Passive Aggressive | Outwardly pleasant but privately resists requests to improve. | Says yes, then does it their own way. Trust erodes. | Says no or yes plainly.
## Unappreciated | Feels talents are ignored and workload is unfair. | Withdraws effort when they feel overlooked. | Does not keep a score of fairness.
## Irritated | Easily annoyed by interruptions, requests or suggestions. | Short with people who add work or advice. | Patient with interruptions and requests.
# Bold | Self-belief: confident and decisive, but slow to take feedback. | Others follow their confidence. Also talks over people and does not learn from mistakes. | Modest and open to feedback. May under-sell themselves.
## Entitled | Believes special gifts deserve special treatment. | Expects exceptions. Teams see unfairness. | Accepts the same rules as everyone.
## Overconfidence | Assumes they will succeed at whatever they attempt. | Underplans and ignores warnings. | Doubts themselves and may hold back.
## Fantasized Talent | Believes they have unusual gifts and were born for greatness. | Inflated view of their impact. Others stop giving feedback. | Realistic about strengths and limits.
# Mischievous | Rules and risk: charming, daring, bends the rules. | Fun and persuasive. Also pushes limits and breaks commitments. | Rule-following and predictable. May seem over-controlled.
## Risky | Seeks risks and bends or breaks inconvenient rules. | Pushes limits. Controls and compliance get nervous. | Stays well inside the rules.
## Impulsive | Acts without weighing long-term consequences. | Quick moves that others have to clean up. | Thinks it through, sometimes too far.
## Manipulative | Uses charm to control others, with no remorse. | People feel handled. Trust drops once they notice. | Straight and direct with people.
# Colorful | Attention and expression: dynamic and engaging, but hungry for the stage. | Lights up a room and wins people over. Also dominates, and loses focus on detail. | Reserved on stage and in company. May under-use visibility.
## Public Confidence | Expects public performances to fascinate others and does not know when to stop. | Takes the floor too long. Meetings run over. | Content to let others speak first.
## Distractible | Easily sidetracked and needs constant stimulation. | Starts many things, finishes few. | Stays with one thing until done.
## Self-Display | Seeks attention through dramatic looks and gestures. | Style gets in the way of substance. | Plain style that lets the content speak.
# Imaginative | Original thinking: creative and unusual, sometimes impractical. | Fresh ideas that others would not reach. Also ideas that others cannot follow or apply. | Practical and conventional. May stick with the known way.
## Eccentric | Holds unusual views and gets absorbed in them. | Others struggle to relate to their thinking. | Familiar, conventional views.
## Special Sensitivity | Believes they see and understand things others cannot. | Dismisses others' reading of a situation. | Open to being shown a different view.
## Creative Thinking | Considers themselves highly creative and confident in problem solving, but bored easily. | Jumps to new solutions before the last is finished. | Prefers proven approaches.
# Diligent | Standards and detail: hardworking and exact, hard to let go. | Reliable, high quality, nothing slips. Also micromanages, and struggles to delegate. | Relaxed about detail. May miss mistakes and loose ends.
## Standards | Holds very high standards for self and others. | Others feel never good enough. | Accepts good enough, sometimes too readily.
## Perfectionistic | Fixates on the quality and detail of finished work. | Polishing delays delivery and delegation. | Ships quickly, with some rough edges.
## Organized | Rigid about schedules, timing, rules and procedures. | Resists change of plan. Others work around them. | Flexible with plans and process.
# Dutiful | Pleasing the boss: loyal and helpful, but slow to disagree. | Dependable and supportive. Also tells the boss what they want to hear, and avoids deciding alone. | Independent and willing to disagree upwards. May seem less loyal.
## Indecisive | Relies on others for advice and avoids deciding alone. | Waits for direction. Decisions stall. | Decides on their own.
## Ingratiating | Eager to please superiors and never contradicts them. | Bosses hear only good news. Peers and team see the gap. | Speaks plainly to those above.
## Conforming | Takes pride in backing superiors and following orders regardless of own opinion. | Follows a poor instruction instead of challenging. | Applies own judgment and says so.
`;

const HPI = `
@hogan-hpi slow
# Adjustment | Composure: how steady someone stays under pressure and criticism. | Calm and resilient. May not show concern when others expect it. | Feels pressure strongly and may react visibly. Self-critical. | +
## Empathy | Free of irritability with people. | Stays warm under pressure. | Short-tempered when people disappoint.
## Not Anxious | Free of anxiety. | Settles quickly before a big event. | Worries and rehearses worst cases.
## No Guilt | Free of regret about mistakes. | Moves on fast from errors. | Replays mistakes and feels bad about them.
## Calmness | Low emotionality. | Even keel in a crisis. | Feelings show on the surface.
## Even-Tempered | Not moody or irritable. | Predictable mood. | Mood shifts are noticed by the team.
## No Complaints | Does not complain. | Gets on with it. | Voices frustration freely.
## Trusting | Not suspicious of others. | Takes people at their word. | Watches for hidden motives.
## Good Attachment | Good relations with authority figures. | Easy with senior people. | Wary of or resistant to authority.
# Ambition | Drive and leadership: initiative, competitiveness, wanting to lead. | Takes charge and pushes for results. Can crowd out quieter voices. | Prefers a supporting role. May not push themselves forward. | +
## Competitive | Competitive, ambitious and persistent. | Strives to win and to be best. | Cooperative and less concerned with ranking.
## Self-Confidence | Confidence in oneself. | Backs their own judgement. | Doubts their own ability.
## Accomplishment | Satisfied with their own performance. | Proud of results. | Never quite satisfied with what they have done.
## Leadership | Tendency to assume leadership roles. | Steps forward and takes charge. | Leaves leading to others.
## Identity | Satisfied with their life tasks. | Settled in their role and path. | Unsure of direction and role.
# Sociability | Social energy: how much people seek company, attention and stimulation. | Outgoing and visible. May talk more than listen. | Quiet and focused. Prefers small groups and written communication. | ~
## No Social Anxiety | Social self-confidence. | At ease with strangers. | Hesitant in unfamiliar social settings.
## Likes Parties | Enjoys social gatherings. | Energised by events and networking. | Finds social events draining.
## Likes Crowds | Finds large crowds exciting. | Comfortable on a big stage. | Prefers smaller groups.
## Experience Seeking | Preference for variety and challenge. | Restless without change. | Settled with the familiar.
## Exhibitionistic | Seeks attention. | Plays to the room. | Content out of the spotlight.
## Entertaining | Charming and amusing. | Uses humour to connect. | Straightforward and serious.
# Interpersonal Sensitivity | Tact and warmth: how perceptive, kind and easy to deal with someone is. | Easy to work with and tuned in. May avoid hard messages. | Direct and tough. Others may find them blunt. | +
## Easy to Live With | Tolerant and easygoing. | People find them easy to work alongside. | Exacting and less tolerant.
## Sensitive | Perceptive and understanding. | Notices mood and unspoken concerns. | Misses or discounts how others feel.
## Caring | Kind and considerate. | Looks out for people. | Less inclined to look after others.
## Likes People | Enjoys being around others. | Seeks out company at work. | Prefers working apart from people.
## No Hostility | Accepting of others. | Slow to judge. | Quick to criticise.
# Prudence | Self-discipline: how reliable, rule-aware and organised someone is. | Dependable and thorough. Can be rigid and slow to adapt. | Flexible and spontaneous. May be inconsistent on follow-through and rules. | +
## Moralistic | Holds firm moral rules. | Sets clear standards. | Relaxed about rules and conventions.
## Mastery | Wants to do things properly. | Careful, high-quality work. | Settles for good enough.
## Virtuous | Sees self as principled. | Others see a person of integrity. | Less concerned with being seen as proper.
## Not Autonomous | Respects rules and supervision. | Works well within structure. | Resists being told what to do.
## Not Spontaneous | Plans and avoids surprises. | Predictable and prepared. | Acts on impulse.
## Impulse Control | Restrains impulses. | Thinks before acting. | Acts quickly, sometimes before thinking.
## Avoids Trouble | Stays out of trouble. | Low risk of rule-breaking. | Comfortable near the edge of the rules.
# Inquisitive | Curiosity and ideas: imagination, interest in learning and novelty. | Generates ideas and questions the status quo. May drift from practical delivery. | Practical and conventional. Prefers the proven approach. | +
## Science Ability | Interest in science and how things work. | Digs into the mechanics. | Less drawn to technical detail.
## Curiosity | Wants to know. | Asks, explores, reads around the subject. | Sticks to what is needed.
## Thrill Seeking | Seeks excitement and risk. | Energised by high stakes. | Prefers safe ground.
## Intellectual Games | Enjoys puzzles and mental play. | Enjoys problem-solving for its own sake. | Less drawn to abstract problems.
## Generates Ideas | Produces many ideas. | Strong at brainstorming. | Fewer ideas, more practical.
## Culture | Interest in the arts and culture. | Broad interests that feed their thinking. | Interests stay close to the job.
# Learning Approach | How they learn: interest in formal learning, reading and information. | Seeks out information and studies new material. | Learns by doing and relies on experience. | +
## Education | Values formal education. | Invests in qualifications and study. | Learns more from experience than courses.
## Math Ability | Comfort with numbers. | Reads and uses data with ease. | Avoids number-heavy tasks.
## Good Memory | Recalls information well. | Brings facts to the table. | Relies on notes and prompts.
## Reading | Enjoys reading. | Takes in a lot from reports and books. | Prefers conversation and demonstration.
#! Occupational Scales | Hogan's work-fit scores built from the HPI scales.
## Service Orientation | Fit with roles that centre on customers. | Warm, attentive and dependable with customers. | Less natural in service roles. | +
## Stress Tolerance | Fit with high-pressure roles. | Steady when the pace and stakes rise. | Pressure may show in mood and decisions. | +
## Reliability | Fit with roles needing dependable conduct. | Follows rules and delivers consistently. | May bend rules or vary in follow-through. | +
## Clerical Potential | Fit with detailed, orderly office work. | Accurate and organised with routine tasks. | Routine detail work may frustrate. | +
## Sales Potential | Fit with sales and persuasion roles. | Energy and resilience for selling. | Selling may take more effort. | +
## Managerial Potential | Fit with management roles. | Leads with energy and structure. | Managing may take more deliberate effort. | +
`;

type Motive = { name: string; about: string; high: string; low: string; val: string };
const MOTIVES: Motive[] = [
  { name: "Aesthetic", about: "Care for quality, style and how things look and feel.", high: "Wants beauty and design in the work, and may over-polish.", low: "Puts function over form and may overlook how things come across.", val: "beauty, design and style" },
  { name: "Affiliation", about: "Wish to be with people and belong to a group.", high: "Wants teamwork and company. May struggle with solo work.", low: "Prefers to work alone and with few interruptions.", val: "being around people and belonging" },
  { name: "Altruistic", about: "Wish to help people and serve the community.", high: "Puts people before output. May find it hard to say no.", low: "Expects people to look after themselves. May seem uncaring.", val: "helping others and serving the community" },
  { name: "Commercial", about: "Interest in money, profit and business results.", high: "Focused on the bottom line and opportunity. May over-weight money.", low: "Less driven by financial reward. May under-weight commercial cost.", val: "money, profit and business results" },
  { name: "Hedonistic", about: "Wish for fun, variety and enjoyment at work.", high: "Wants a lively, informal place to work. May resist formality.", low: "Serious and formal. May find playfulness distracting.", val: "fun, variety and enjoyment" },
  { name: "Power", about: "Wish for authority, influence and getting ahead.", high: "Seeks status and competition. May crowd others out.", low: "Shares decisions and avoids competition. May not push for influence.", val: "authority, influence and getting ahead" },
  { name: "Recognition", about: "Wish for praise, visibility and being noticed.", high: "Works for acknowledgement. Needs to hear that it matters.", low: "Content behind the scenes. May not claim credit when due.", val: "praise, visibility and being noticed" },
  { name: "Science", about: "Interest in evidence, analysis and how things work.", high: "Wants data and logic before deciding. May slow decisions.", low: "Decides by feel and experience. May skip the evidence.", val: "evidence, analysis and understanding how things work" },
  { name: "Security", about: "Wish for predictability, stability and low risk.", high: "Wants clear structure and certainty. May resist change.", low: "At ease with risk and uncertainty. May underestimate danger.", val: "predictability, stability and low risk" },
  { name: "Tradition", about: "Respect for established standards and convention.", high: "Holds to proven ways and principles. May resist new methods.", low: "Questions convention and favours change. May unsettle those who value stability.", val: "established standards, convention and principle" },
];
const SUBS: [string, (v: string) => [string, string, string]][] = [
  ["Lifestyles", (v) => ["How they live day to day.", `Everyday life is organised around ${v}.`, `Everyday life is not built around ${v}.`]],
  ["Beliefs", (v) => ["What they hold to be true and important.", `Believes ${v} really matter.`, `Sees ${v} as secondary.`]],
  ["Occupational Preferences", (v) => ["The kind of work they would choose.", `Wants a role that gives room for ${v}.`, `Does not need the role to offer ${v}.`]],
  ["Aversions", (v) => ["What they push back on.", `Reacts against settings that lack ${v}.`, `Puts up with settings that lack ${v}.`]],
  ["Preferred Associates", (v) => ["The people they like to work with.", `Likes working with people who care about ${v}.`, `Is neutral about colleagues' interest in ${v}.`]],
];
const MVPI = "@hogan-mvpi stable\n" + MOTIVES.map((m) => `# ${m.name} | ${m.about} | ${m.high} | ${m.low} | ~\n` + SUBS.map(([s, f]) => { const [a, h, l] = f(m.val); return `## ${m.name}: ${s} | ${a} | ${h} | ${l}`; }).join("\n")).join("\n");

export const HOGAN_DATA = HDS + HPI + MVPI;
