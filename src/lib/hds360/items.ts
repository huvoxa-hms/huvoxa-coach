/**
 * HDS 360 observer layer. Five business-language items per HDS scale. Raters never see scale names.
 * The coachee's own HDS percentiles come from the Hogan report the coach imports (assessment "hogan-hds"); the HDS items
 * themselves are never reproduced here. Development content is Vitalenty's own wording.
 */
export const FREQUENCY = ["Never", "Rarely", "Sometimes", "Often", "Almost always"] as const;

export type DerailerDef = {
  /** Scale name exactly as the hogan-hds plugin spells it (US spelling). */
  scale: string;
  label: string;
  theme: string;
  items: string[];
  insight: { blind: string; acknowledged: string; selfCritical: string; none: string };
  timeframe: string;
  actions: string[];
  indicators: string[];
};

export const DERAILERS: DerailerDef[] = [
  {
    scale: "Excitable", label: "Excitable", theme: "Mood swings and enthusiasm that fades",
    items: [
      "This leader's enthusiasm for new projects visibly drops once initial momentum fades.",
      "This leader's mood or energy shifts noticeably in response to setbacks or criticism.",
      "This leader withdraws or disengages when things don't go as planned.",
      "Team members adjust their communication style to match this leader's current mood.",
      "This leader expresses strong support for an idea, then becomes critical of it shortly after.",
    ],
    insight: {
      blind: "Your team sees mood and energy shifts that you do not recognise in yourself. They may be managing you, and that limits the candour you receive.",
      acknowledged: "You are aware of your emotional range, which is a strength. The risk is that your team has learned to read your mood as a performance signal and adjusts accordingly.",
      selfCritical: "You feel your emotional swings more than others see them. That can mean you contain them well. Explore what it costs you.",
      none: "Not a current signal. Watch it during sustained pressure or setbacks.",
    },
    timeframe: "30-60 days: set up a pressure routine. 90 days: debrief with the team.",
    actions: [
      "Keep a private checklist you run before high-stakes meetings, so your visible emotional state is a choice.",
      "Ask a trusted peer to signal you when energy shifts become visible in reviews or presentations.",
      "In your next team retrospective, name the pattern and invite direct feedback on its impact.",
    ],
    indicators: ["Team members say it is easier to bring you difficult news.", "No visible mood shift in your next three high-stakes meetings.", "Peer feedback at 90 days notes steadier emotional consistency."],
  },
  {
    scale: "Skeptical", label: "Sceptical", theme: "Distrust of motives and hidden agendas",
    items: [
      "This leader questions the motives behind colleagues' suggestions or decisions.",
      "This leader appears to assume there is a hidden agenda in information shared with them.",
      "This leader finds it difficult to extend trust to people they haven't worked with closely.",
      "This leader challenges decisions or data in ways that slow progress unnecessarily.",
      "This leader takes a long time to rebuild confidence after a perceived betrayal or failure.",
    ],
    insight: {
      blind: "Others experience you as doubting their motives. You may feel you are simply being careful.",
      acknowledged: "You and your team both see distrust at work. Awareness is the base; the work is giving people the benefit of the doubt on purpose.",
      selfCritical: "You rate your scepticism higher than your team observes. You may filter it before it shows, which is functional. Check what you hold back.",
      none: "Not a current signal. Watch it after any breach of trust.",
    },
    timeframe: "Ongoing reflection. Exploratory unless others also see it.",
    actions: [
      "Journal where your scepticism sits that your team does not see. Is useful information being edited out?",
      "With your coach, explore whether private distrust of certain stakeholders limits what you share with your team.",
      "Before challenging a decision, state the strongest honest reason the other person might be right.",
    ],
    indicators: ["Journal reviewed with your coach at 30 and 60 days.", "One relationship identified where unspoken scepticism limits your effectiveness.", "Colleagues report fewer cases of being second-guessed."],
  },
  {
    scale: "Cautious", label: "Cautious", theme: "Risk aversion and slow decisions",
    items: [
      "This leader avoids committing to a course of action until they have more certainty than the situation allows.",
      "This leader seeks additional data or approval before making decisions they are empowered to make.",
      "This leader is reluctant to take calculated risks even when the cost of inaction is high.",
      "This leader's teams experience delays in direction due to this leader's hesitation.",
      "This leader responds to ambiguity by deferring rather than deciding.",
    ],
    insight: {
      blind: "Your team sees hesitation and delay that you read as prudence.",
      acknowledged: "You and your team both see risk aversion as a live pattern. It is coachable because you already know it; the gap is acting differently under real pressure.",
      selfCritical: "You feel more cautious than your team sees. Your hesitation may be mostly internal. Ask what it costs you in energy.",
      none: "Not a current signal. Watch it in high-stakes or high-visibility decisions.",
    },
    timeframe: "Immediate: apply the 5-day rule. Quarterly: review your decision log.",
    actions: [
      "Set a personal rule: any decision within your authority that has waited five working days gets decided within 24 hours.",
      "Track decisions you deferred in the last 90 days. Mark each as needing more data or avoidance, and share with your coach.",
      "Once a month, choose one significant decision and act at about 70 percent information. Record the outcome.",
    ],
    indicators: ["No decision at your level older than five working days.", "At least one documented decision made at 70 percent information.", "Direct reports say they get direction faster."],
  },
  {
    scale: "Reserved", label: "Reserved", theme: "Withdrawal and poor communication",
    items: [
      "This leader is difficult to read — team members are unsure where they stand.",
      "This leader shares little personal context or acknowledgement in team interactions.",
      "This leader withdraws from group conversation during periods of stress or conflict.",
      "This leader's direct reports feel disconnected from their leader's thinking.",
      "This leader is less available or communicative when under pressure.",
    ],
    insight: {
      blind: "Your team feels distance that you may experience as focus or calm.",
      acknowledged: "You and your team both notice withdrawal under pressure. The work is staying in contact when it feels least natural.",
      selfCritical: "You feel more withdrawn than your team sees. Check whether you are more present in low-pressure periods than in high-pressure ones.",
      none: "Not a current signal. Watch it under heavy workload.",
    },
    timeframe: "60-day observation exercise.",
    actions: [
      "Log your availability and emotional presence for 60 days. Note whether withdrawal follows workload or conflict.",
      "Share your thinking earlier: send a two-line note on where you stand before important decisions.",
      "Agree with your team one signal that tells them you are under pressure but still available.",
    ],
    indicators: ["A 60-day log is complete.", "You can name what triggers withdrawal for you.", "Direct reports say they know where they stand."],
  },
  {
    scale: "Leisurely", label: "Leisurely", theme: "Passive resistance behind polite agreement",
    items: [
      "This leader appears to agree with feedback or direction but does not change their behaviour.",
      "This leader avoids confrontation but expresses resistance through delays or lack of action.",
      "This leader prioritises their own agenda over team or organisational priorities when there is a conflict.",
      "This leader becomes less cooperative with people or processes they feel are unfair.",
      "This leader is slow to implement feedback or decisions they did not initiate.",
    ],
    insight: {
      blind: "This is often the highest-risk blind spot. You feel collaborative and reasonable. Your team experiences agreement without action, especially on decisions you did not originate.",
      acknowledged: "You and your team both see resistance that stays polite. Naming it early lets you disagree openly instead of slowly.",
      selfCritical: "You see more resistance in yourself than others do. Check whether you swallow disagreement and carry it.",
      none: "Not a current signal. Watch it when directions are imposed from above.",
    },
    timeframe: "Immediate: written commitments. 60 days: blind spot interviews with direct reports.",
    actions: [
      "After every meeting where you get direction or feedback, send a short written note of what you will do differently and by when.",
      "Ask your three most senior direct reports privately: 'When you think I disagree with something, what does my behaviour look like?' Do not defend the answers.",
      "With your coach, pick the top two decisions in the last six months where you delayed or softened implementation. Reconstruct the sequence honestly.",
    ],
    indicators: ["Written commitment notes sent within 24 hours of key meetings for 30 days in a row.", "Direct report interviews done with documented findings.", "Three past slow implementations reconstructed and shared with your coach."],
  },
  {
    scale: "Bold", label: "Bold", theme: "Entitlement and credit-taking",
    items: [
      "This leader takes credit for outcomes that were significantly shaped by others.",
      "This leader struggles to acknowledge when they are wrong, especially in front of others.",
      "This leader overestimates their own contribution relative to the team.",
      "This leader expects to be treated as a high-priority stakeholder regardless of context.",
      "This leader responds defensively to challenge or constructive criticism.",
    ],
    insight: {
      blind: "Colleagues see entitlement and credit-claiming that you do not recognise. People start to hold back ideas and attribution when they doubt recognition will be shared fairly.",
      acknowledged: "You and your colleagues both see strong self-belief at work. The task is making room for others to be seen.",
      selfCritical: "You rate your confidence as a risk more than others do. Check whether you hold yourself back more than you need to.",
      none: "Not a current signal. Watch it after successes and promotions.",
    },
    timeframe: "Immediate: attribution practice. 90 days: structured debrief with your line manager.",
    actions: [
      "In your next three presentations or reviews, name specific contributors before you present the outcome. Notice whether it feels unnatural; that is diagnostic.",
      "When you are praised for a team result, answer: 'The team drove this. Let me tell you what [name] did.'",
      "Ask your line manager for a structured 360 debrief on how stakeholders experience your response to challenge. Do not brief them first.",
    ],
    indicators: ["Named attribution in your next three public forums.", "A 360 debrief done with no pre-briefing.", "Peers report more openness to challenge within 90 days."],
  },
  {
    scale: "Mischievous", label: "Mischievous", theme: "Commitments that do not land",
    items: [
      "This leader makes commitments they know they may not be able to keep.",
      "This leader uses charm or persuasion to reduce accountability after things go wrong.",
      "This leader takes risks that are not well-calibrated to the potential downside.",
      "This leader finds ways around processes or rules when it suits their goal.",
      "This leader's verbal commitments don't always match their follow-through.",
    ],
    insight: {
      blind: "Your team sees promises that do not land. They do not read it as deception; they read it as overconfidence in your follow-through and too little weight on the cost to them.",
      acknowledged: "You and others both see risk-taking and loose commitments. Structure around promises will do more than good intentions.",
      selfCritical: "You see more of this in yourself than others do. Check whether you are over-correcting and becoming too rigid.",
      none: "Not a current signal. Watch it when workload spikes.",
    },
    timeframe: "Immediate: no verbal commitments. 30 days: commitment audit.",
    actions: [
      "Stop making verbal commitments in meetings. Say: 'I'll confirm that in writing by [day].' It gives you time to check your capacity.",
      "Audit the last 30 days of promises: kept, changed or dropped. Share it with your assistant or chief of staff.",
      "Give your direct reports explicit permission to flag an overdue commitment out loud, without escalating.",
    ],
    indicators: ["No verbal commitment without written confirmation for 30 days.", "Audit done and reviewed with your coach.", "Direct reports have permission to flag overdue commitments."],
  },
  {
    scale: "Colorful", label: "Colourful", theme: "Attention-seeking and performance over substance",
    items: [
      "This leader draws attention to themselves in ways that distract from the task at hand.",
      "This leader dominates meetings or conversations in ways that reduce others' contribution.",
      "This leader prioritises how a decision looks over whether it is the right decision.",
      "This leader seeks recognition in ways that feel disproportionate to the situation.",
      "This leader's communication style is more performance than substance.",
    ],
    insight: {
      blind: "Others see a need for the spotlight that you may experience as energy and engagement.",
      acknowledged: "You and others both see a strong presence. The work is directing it to serve the room.",
      selfCritical: "You see more attention-seeking in yourself than others do. Check whether you mute your presence more than the situation needs.",
      none: "Not a current signal. Watch it in high-visibility settings.",
    },
    timeframe: "60 days.",
    actions: ["In each meeting, speak last on at least one topic.", "Ask a colleague to note your airtime in three meetings.", "Before presenting, write the one decision you want the room to make."],
    indicators: ["Airtime is spread more evenly in meetings.", "Colleagues report more room to contribute."],
  },
  {
    scale: "Imaginative", label: "Imaginative", theme: "Ideas without grounding, shifting direction",
    items: [
      "This leader pursues ideas that sound compelling but lack practical grounding.",
      "This leader changes direction frequently in ways that disrupt team focus.",
      "This leader's ideas are difficult to operationalise without significant rework.",
      "This leader prioritises novelty over what has been proven to work.",
      "This leader loses interest in implementation once the concept phase is over.",
    ],
    insight: {
      blind: "Others see direction changes and unfinished ideas that you experience as creativity.",
      acknowledged: "You and others both see a pull toward the new. Pair every idea with an owner and a first step.",
      selfCritical: "You see more of this in yourself than others do. Check whether you edit your ideas too early.",
      none: "Not a current signal. Watch it in strategy cycles.",
    },
    timeframe: "60 days.",
    actions: ["Limit active new initiatives to the number the team can finish.", "For each idea, name the owner, the first step and the stop rule.", "Ask the team which past idea they would still like finished."],
    indicators: ["Fewer abandoned initiatives.", "Team says direction is steadier."],
  },
  {
    scale: "Diligent", label: "Diligent", theme: "Perfectionism and micromanagement",
    items: [
      "This leader holds others to a standard of perfection that is not proportionate to the task.",
      "This leader finds it difficult to delegate because they don't trust others to do it their way.",
      "This leader's attention to detail creates bottlenecks for the team.",
      "This leader becomes critical or corrective in situations where good enough is acceptable.",
      "This leader creates anxiety in their team through excessive quality monitoring.",
    ],
    insight: {
      blind: "Others experience control and bottlenecks that you see as high standards.",
      acknowledged: "You and others both see a high standard at work. The task is choosing where it matters.",
      selfCritical: "You see yourself as more exacting than others do. Check whether your standards cost you more than your team notices.",
      none: "Not a current signal. Watch it at deadline and audit time.",
    },
    timeframe: "60 days.",
    actions: ["For each task, say which of three levels it needs: good enough, solid or exceptional.", "Hand over one task completely, including how it is done.", "Ask what you review that you do not need to."],
    indicators: ["Fewer items waiting on your review.", "Team members own more final decisions."],
  },
  {
    scale: "Dutiful", label: "Dutiful", theme: "Avoiding disagreement with those above",
    items: [
      "This leader avoids expressing disagreement with senior stakeholders even when it is warranted.",
      "This leader prioritises keeping the peace over surfacing important concerns.",
      "This leader defers to authority in situations where independent judgement is expected.",
      "This leader's team lacks confidence that their leader will advocate for them with senior leadership.",
      "This leader avoids conflict with those above them even when there is a real cost to doing so.",
    ],
    insight: {
      blind: "Your team sees you holding back with seniors. You may see it as loyalty and respect.",
      acknowledged: "You and others both see deference. The work is saying the useful thing, respectfully, even when it is uncomfortable.",
      selfCritical: "You see more deference in yourself than others do. Check whether you rehearse disagreement but do speak up when it counts.",
      none: "Not a current signal. Watch it with a new, senior or forceful manager.",
    },
    timeframe: "60 days.",
    actions: ["Once a week, raise one concern with a senior person, prepared in advance.", "Ask your team what they wish you would push for upward.", "Practise 'I see it differently, and here is why' with your coach."],
    indicators: ["At least four concerns raised upward in 60 days.", "Team says you advocate for them."],
  },
];

export const ITEM_COUNT = DERAILERS.reduce((t, d) => t + d.items.length, 0);
/** Item keys are stable: <scale>.<n>. Responses are stored by key, never by wording. */
export const itemKey = (scale: string, n: number) => `${scale}.${n}`;
export const ALL_ITEMS = DERAILERS.flatMap((d) => d.items.map((text, i) => ({ key: itemKey(d.scale, i), scale: d.scale, text })));
export const GROUPS = [
  { id: "line", label: "Line manager", plural: "Line managers", min: 1 },
  { id: "peer", label: "Peer", plural: "Peers", min: 3 },
  { id: "direct", label: "Direct report", plural: "Direct reports", min: 3 },
] as const;
export type GroupId = (typeof GROUPS)[number]["id"];
