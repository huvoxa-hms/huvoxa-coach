/** NEO (5 domains, 30 facets), 16PF (5 global, 16 primary), SHL OPQ32 (3 domains, 32 scales), MBTI (4 preferences, 20 Step II facets), EQ-i 2.0 (5 composites, 15 subscales). Original wording. */
const NEO = `
@neo slow
# Neuroticism | How easily distress, worry and strong feeling are triggered. | Feels pressure early and strongly. Can be self-critical and tense. | Calm and hard to rattle. May underplay risk or others' worry. | !
## Anxiety | Tendency to worry and anticipate trouble. | Plans around what could go wrong. Tense before events. | Relaxed about what might happen.
## Angry Hostility | How readily frustration turns into anger. | Irritation shows and others notice it. | Slow to anger. Rarely bitter.
## Depression | Tendency to low mood, discouragement and guilt. | Setbacks weigh heavily and last. | Resilient mood after setbacks.
## Self-Consciousness | Sensitivity to what others think. | Easily embarrassed. Holds back in company. | At ease being observed and criticised.
## Impulsiveness | Difficulty resisting urges and cravings. | Acts on the moment, regrets later. | Controls urges and delays reward.
## Vulnerability | How quickly they feel overwhelmed under stress. | Struggles to think clearly in a crisis. | Copes and decides well under stress.
# Extraversion | Energy for people, activity and stimulation. | Outgoing and energetic. Can talk over quieter colleagues. | Reserved and independent. May be overlooked in groups. | +
## Warmth | Friendliness and affection toward others. | Quickly builds rapport. | Formal and reserved with people.
## Gregariousness | Preference for company and crowds. | Seeks company. Struggles with isolation. | Prefers solitude and small groups. | ~
## Assertiveness | Social dominance and speaking up. | Takes the lead and says what they think. | Lets others lead. Holds back opinions.
## Activity | Pace and energy. | Fast, busy, always on the go. | Slower, steadier tempo.
## Excitement-Seeking | Need for stimulation and risk. | Looks for thrills and novelty. | Prefers calm and low-key. | ~
## Positive Emotions | Tendency to feel joy and enthusiasm. | Brings energy and optimism. | More measured and sober.
# Openness | Interest in new ideas, experiences and imagination. | Curious and original. May lose interest in routine. | Practical and conventional. Prefers the proven way. | +
## Fantasy | Active imagination. | Rich inner world and vision. | Grounded in the here and now. | ~
## Aesthetics | Appreciation of beauty and art. | Drawn to design and the arts. | Less moved by art and beauty. | ~
## Feelings | Openness to own emotions. | Aware of and open about feelings. | Rarely dwells on or shows feelings.
## Actions | Willingness to try new activities. | Seeks variety and change. | Prefers routine and familiar settings.
## Ideas | Intellectual curiosity. | Enjoys debate and new theories. | Prefers the concrete and practical.
## Values | Readiness to re-examine values. | Questions convention and authority. | Holds to traditional values.
# Agreeableness | Cooperation, trust and concern for others. | Warm and cooperative. May avoid hard conversations. | Direct, competitive and sceptical. May seem tough. | +
## Trust | Belief that others mean well. | Gives benefit of the doubt. | Wary of motives.
## Straightforwardness | Frankness and sincerity. | Says it plainly. | More guarded and strategic in what they say.
## Altruism | Active concern for others' welfare. | Helps readily, may overextend. | Looks after their own interests first.
## Compliance | How they handle conflict and authority. | Yields and defers. | Stands their ground and competes. | ~
## Modesty | Humility and low-key self-presentation. | Plays down achievements. | Comfortable promoting themselves. | ~
## Tender-Mindedness | Sympathy and compassion. | Moved by others' circumstances. | Hard-headed and objective. | ~
# Conscientiousness | Organisation, reliability and self-discipline. | Dependable and thorough. May be rigid or work too hard. | Flexible and spontaneous. May be inconsistent with detail and deadlines. | +
## Competence | Belief in own capability. | Confident to take on tasks. | Doubts own ability.
## Order | Neatness and organisation. | Tidy, systematic, structured. | Relaxed about order.
## Dutifulness | Sense of obligation. | Keeps promises, follows the rules. | Looser about obligations and rules.
## Achievement Striving | Drive to achieve. | Sets high goals and works hard. | Easygoing about goals.
## Self-Discipline | Staying with tasks until done. | Finishes what they start. | Gets distracted. Starts more than they finish.
## Deliberation | Thinking before acting. | Careful and cautious. | Quick and spontaneous.
`;

const PF = `
@16pf slow
# Extraversion | Outgoing energy: how much they seek and enjoy social contact. | Sociable and expressive. May talk before thinking. | Reserved and self-contained. Quiet in groups. | +
# Anxiety | How easily they feel worry and tension. | Feels pressure strongly. Can be restless and self-doubting. | Calm and composed. May underplay concern. | !
# Tough-Mindedness | How much they rely on logic and practicality over feeling and imagination. | Pragmatic and direct. May seem unmoved by feelings. | Open, imaginative and sensitive. May be swayed by feeling. | ~
# Independence | How strongly they take the lead and form their own view. | Assertive and forceful. May steamroll. | Accommodating and agreeable. May defer too much. | ~
# Self-Control | How much they restrain impulse and follow structure. | Disciplined and organised. Can be rigid. | Spontaneous and flexible. May be inconsistent. | +
#! Primary Factors | The sixteen underlying factors that make up the five global scores.
## Warmth | Interest in and attachment to people. | Caring and attentive to people. | Distant and impersonal. | +
## Reasoning | Speed and ease of abstract thinking. | Grasps complex ideas quickly. | Prefers concrete, practical problems. | +
## Emotional Stability | Steadiness of mood. | Calm under strain and bounces back. | Moods and feelings sway easily. | +
## Dominance | Wish to influence and control. | Forceful and competitive. | Cooperative and mild. | ~
## Liveliness | Spontaneity and enthusiasm. | Animated, expressive. | Serious and restrained. | ~
## Rule-Consciousness | Respect for rules and standards. | Conscientious and principled. | Unconventional and open to bending rules. | ~
## Social Boldness | Ease in taking social risks. | Confident in front of others. | Shy and cautious in groups. | ~
## Sensitivity | Tender-mindedness and aesthetic feeling. | Intuitive and empathic. May be swayed by emotion. | Objective and tough. | ~
## Vigilance | Wariness of others' motives. | Questioning and guarded. | Trusting and easygoing. | !
## Abstractedness | Orientation to ideas over practicalities. | Imaginative. May lose touch with detail. | Practical and grounded. | ~
## Privateness | Guardedness about self. | Discreet and polished. May seem opaque. | Open and straightforward. | ~
## Apprehension | Worry and self-doubt. | Self-critical and anxious. | Self-assured and untroubled. | !
## Openness to Change | Readiness to try new ways. | Experimental and flexible. | Traditional and attached to the familiar. | +
## Self-Reliance | Preference to work alone and decide alone. | Self-sufficient. May not ask for help. | Group-oriented. Seeks company and consensus. | ~
## Perfectionism | Drive for order and exact standards. | Organised and self-disciplined. | Tolerant of disorder and loose ends. | ~
## Tension | Restless, impatient drive. | Driven, impatient, keyed up. | Patient and relaxed. | !
`;

const OPQ = `
@shl-opq slow
# Relationships | How they deal with other people: influencing, mixing and caring. | Strong people focus: visible, active in relationships. | Self-reliant and task-focused with people. | +
## Persuasive | Enjoys selling, negotiating and changing minds. | Brings others round. May push too hard. | Prefers not to persuade or sell. | ~
## Controlling | Takes charge and directs others. | Leads from the front. May overstep. | Leaves leadership to others. | ~
## Outspoken | Speaks freely and challenges. | Says what they think. May seem blunt. | Holds back opinions. | ~
## Independent Minded | Prefers own view and way. | Not swayed by group opinion. | Goes along with the group. | ~
## Outgoing | Lively, sociable and talkative. | Draws energy from company. | Reserved and quiet in company. | ~
## Affiliative | Enjoys the company of others. | Prefers working with people. | Content working alone. | ~
## Socially Confident | At ease meeting new people. | Comfortable with strangers and senior people. | Shy or hesitant in new company. | +
## Modest | Plays down achievements. | Understated. May under-sell results. | Comfortable talking about success. | ~
## Democratic | Consults and involves others in decisions. | Involves the team. May slow decisions. | Decides alone and tells others. | ~
## Caring | Considerate and supportive of others. | Looks out for people and their needs. | Detached from others' problems. | +
# Thinking Style | How they approach problems, ideas and the work itself. | Strong analytic, strategic and structured thinking. | More intuitive and practical in approach. | +
## Data Rational | Prefers facts, figures and logic. | Strong with numbers and evidence. | Less comfortable with data. | +
## Evaluative | Analyses and challenges. | Critical eye for flaws and risks. | Accepts information at face value. | +
## Behavioural | Interested in what motivates people. | Reads and analyses behaviour. | Less curious about why people act as they do. | +
## Conventional | Prefers the tried and tested. | Keeps to established methods. | Open to unconventional approaches. | ~
## Conceptual | Enjoys abstract and theoretical ideas. | Thinks in models and principles. | Prefers practical, concrete matters. | +
## Innovative | Generates new ideas and solutions. | Fresh approaches and original thinking. | Prefers refining what exists. | +
## Variety Seeking | Likes change and new activities. | Restless with routine. | Content with routine. | ~
## Adaptable | Adjusts to change in people and situations. | Flexes style as needed. | Prefers a fixed way of working. | +
## Forward Thinking | Plans ahead and takes the long view. | Strategic and prepared. | Focuses on the present. | +
## Detail Conscious | Attends to detail and accuracy. | Careful and precise. | Looks at the big picture over detail. | +
## Conscientious | Persists and completes tasks. | Reliable and dependable. | Less concerned with finishing. | +
## Rule Following | Follows rules and procedures. | Respects process and policy. | Bends rules when they get in the way. | ~
# Feelings and Emotions | How they handle feelings, pressure and drive. | Composed, optimistic and driven. | Feels pressure and strain more readily. | +
## Relaxed | Calm and unflustered. | Stays calm under pressure. | Feels tense under pressure. | +
## Worrying | Anticipates problems and dwells on them. | Prepares for what could go wrong. May stay tense. | Untroubled by what might go wrong. | !
## Tough Minded | Hard to hurt or offend. | Takes criticism in stride. | Takes criticism personally. | +
## Optimistic | Sees the bright side. | Cheerful about outcomes. | Cautious about outcomes. | +
## Trusting | Believes others are honest. | Takes people at their word. | Questions others' motives. | ~
## Emotionally Controlled | Keeps feelings private. | Reserved about emotion. | Shows emotions openly. | ~
## Vigorous | Energetic and active. | Energy for long days. | Prefers a measured pace. | +
## Competitive | Wants to win. | Driven to beat the field. | Less concerned with winning. | ~
## Achieving | Ambitious and goal-driven. | Sets and pursues stretch goals. | Content with current position. | +
## Decisive | Decides quickly. | Swift with decisions. May miss detail. | Deliberates before deciding. | ~
`;

const MBTI = `
@mbti stable
# Extraversion | Where attention and energy go: outward to people and action, or inward to thoughts. High leans to E, low leans to I. | Talks it through, energised by company and activity. | Reflects before speaking, energised by quiet and depth. | ~
## Initiating | Introducing themselves and starting contact (opposite: Receiving). | Starts conversations and introductions. | Waits to be approached.
## Expressive | Openly shows thoughts and feelings (opposite: Contained). | Easy to read. Shares freely. | Private and composed.
## Gregarious | Wide circle and many contacts (opposite: Intimate). | Mixes broadly. | Few close relationships.
## Active | Energy from doing and talking (opposite: Reflective). | Thinks out loud and acts quickly. | Thinks it over before acting.
## Enthusiastic | Lively and animated (opposite: Quiet). | Shows energy and excitement. | Calm and measured.
# Sensing | How information is taken in: facts and detail, or patterns and possibilities. High leans to S, low leans to N. | Grounded in facts, detail and what works now. | Drawn to patterns, meaning and what could be. | ~
## Concrete | Literal and specific (opposite: Abstract). | Sticks to facts and examples. | Thinks in ideas and principles.
## Realistic | Practical and down to earth (opposite: Imaginative). | Deals with what is. | Plays with what might be.
## Practical | Focus on usefulness (opposite: Conceptual). | Wants it to work. | Wants it to make sense.
## Experiential | Trusts experience (opposite: Theoretical). | Learns by doing. | Learns through models and theory.
## Traditional | Prefers the tried way (opposite: Original). | Keeps proven methods. | Looks for a new way.
# Thinking | How decisions are made: logic and consistency, or values and people. High leans to T, low leans to F. | Weighs logic, fairness and consistency first. | Weighs impact on people and values first. | ~
## Logical | Decides by analysis (opposite: Empathetic). | Cause and effect first. | People and feelings first.
## Reasonable | Fairness by principle (opposite: Compassionate). | Applies the rule evenly. | Bends the rule for the person.
## Questioning | Challenges and probes (opposite: Accommodating). | Tests every claim. | Goes along to keep harmony.
## Critical | Notices flaws quickly (opposite: Accepting). | Points out what is wrong. | Looks for what is right.
## Tough | Firm and unsentimental (opposite: Tender). | Holds the line. | Softer and gentler.
# Judging | How they approach the outer world: planned and settled, or flexible and open. High leans to J, low leans to P. | Plans, decides and closes things out. | Keeps options open and adapts as things develop. | ~
## Systematic | Organised approach (opposite: Casual). | Structured and orderly. | Relaxed about structure.
## Planful | Plans ahead (opposite: Open-ended). | Works to a plan. | Keeps plans loose.
## Early Starting | Starts early (opposite: Pressure-prompted). | Gets going well ahead of deadlines. | Energised by the deadline.
## Scheduled | Works to a timetable (opposite: Spontaneous). | Prefers fixed times. | Prefers to see how the day goes.
## Methodical | Step by step (opposite: Emergent). | Works through in order. | Lets the approach emerge.
`;

const EQI = `
@eqi trainable
# Self-Perception | Knowing and accepting yourself, and working toward your own goals. | Self-aware, confident and purposeful. | Less sure of own strengths and direction. | +
## Self-Regard | Respect for and confidence in yourself. | Secure in own worth and limits. | Self-critical, unsure of own worth. | + | self-awareness+;influence-presence+
## Self-Actualization | Pursuit of meaningful goals and growth. | Purposeful and committed to growth. | Drifting. Less clear on what matters. | + | drive-achievement+;adaptability-learning+
## Emotional Self-Awareness | Recognising your own feelings and what drives them. | Reads their own feelings and triggers. | Often surprised by own reactions. | + | self-awareness+
# Self-Expression | Expressing feelings, views and needs openly and in a healthy way. | Open, assertive and independent. | Holds back feelings and views. | +
## Emotional Expression | Expressing feelings openly. | Others know how they feel. | Keeps feelings inside. | + | relationship-warmth+;influence-presence+
## Assertiveness | Stating needs and views clearly and respectfully. | Says what they need without aggression. | Avoids asking for what they need. | + | influence-presence+;conflict-handling+
## Independence | Self-direction without needing reassurance. | Decides without needing approval. | Looks to others for reassurance. | + | decision-making+;leadership-empowerment+
# Interpersonal | Building and keeping relationships, and caring about others. | Warm, trusted and tuned in to people. | Less connected or less aware of others. | +
## Interpersonal Relationships | Building trusting, mutually satisfying relationships. | Close, trusted relationships. | Few close relationships. | + | relationship-warmth+;collaboration-teamwork+
## Empathy | Understanding and appreciating how others feel. | Picks up on what others feel. | Misses or discounts others' feelings. | + | relationship-warmth+
## Social Responsibility | Contributing to the group and community. | Acts for the good of the group. | Focused on own interests. | + | collaboration-teamwork+;integrity-values+
# Decision Making | Using emotion wisely in decisions: sound problem-solving, reading reality and controlling impulse. | Clear, grounded decisions even under emotion. | Decisions may be swayed by emotion or impulse. | +
## Problem Solving | Solving problems where emotions are involved. | Works through emotional problems calmly. | Gets stuck when emotions run high. | + | decision-making+;strategic-thinking+
## Reality Testing | Seeing things as they are. | Objective about situations. | Reads situations through own feelings. | + | decision-making+;self-awareness+
## Impulse Control | Resisting or delaying an urge to act. | Pauses before reacting. | Acts or speaks on impulse. | + | emotional-regulation+;decision-making+
# Stress Management | Coping with stress, adapting to change and staying hopeful. | Resilient, flexible and optimistic. | Stress and change weigh heavily. | +
## Flexibility | Adapting to unfamiliar or changing situations. | Adjusts quickly to change. | Unsettled by change. | + | adaptability-learning+
## Stress Tolerance | Coping with stressful situations. | Stays effective under pressure. | Performance drops under pressure. | + | emotional-regulation+
## Optimism | Staying positive and hopeful. | Expects things to work out. | Expects setbacks. | + | emotional-regulation+;adaptability-learning+
# Total EI | The overall emotional intelligence composite. | Strong overall emotional intelligence. | Emotional skills overall are an area to build. | + | self-awareness+;relationship-warmth+;emotional-regulation+
# Well-Being | An indicator of overall contentment and satisfaction. | Content and satisfied with life and work. | Low contentment, which can colour everything else. | + | emotional-regulation+;adaptability-learning+
`;

export const PERSONALITY_DATA = NEO + PF + OPQ + MBTI + EQI;
