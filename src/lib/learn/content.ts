/**
 * Training content for both apps. One source of truth: the Learn pages, the search box and the
 * overview-video scripts all read from here. Keep every step short. Coaches explore, coachees are busy.
 * `to` is a path for coaches, or a tab name for coachees (the page turns it into a link).
 */
export type Check = { q: string; options: string[]; answer: number; why: string };
export type Step = { title: string; body: string; to?: string; toLabel?: string; check?: Check };
export type Module = { id: string; title: string; minutes: number; blurb: string; icon: string; steps: Step[] };
export type Faq = { q: string; a: string; to?: string; toLabel?: string; words: string };
export type Scene = { t: string; say: string; show: string };

/* ------------------------------ COACH ------------------------------ */
export const COACH_MODULES: Module[] = [
  { id: "start", title: "Your first coachee", minutes: 3, icon: "◧", blurb: "Add someone, invite them, set the goal.", steps: [
    { title: "Add the coachee", body: "Open Coachees and add a name and email. That is all you need. Everything else can wait.", to: "/coachees", toLabel: "Open Coachees" },
    { title: "Send their app link", body: "Each coachee gets a personal link that opens their own phone app. No password, no download. Send it from their profile.", check: { q: "What does a coachee need to open their app?", options: ["A password and an app store download", "Only their personal link", "An invite from their employer"], answer: 1, why: "The link is the key. It opens straight to their app, so nothing stands between them and the work." } },
    { title: "Agree the goal together", body: "Add the goal in their profile and set a starting confidence score. This is what progress is measured against later.", to: "/coachees", toLabel: "Pick a coachee" },
  ] },
  { id: "session", title: "Run a session", minutes: 4, icon: "◉", blurb: "Prepare, record with consent, close with an experiment.", steps: [
    { title: "Prepare in a minute", body: "Before a session, the coachee's profile shows what they did since last time, their experiments and what they want to talk about.", to: "/coachees", toLabel: "Open a coachee" },
    { title: "Record only with consent", body: "Record starts by asking the coachee to agree on their own phone. Nothing is recorded until they do. You can stop at any time.", to: "/record", toLabel: "See Record", check: { q: "When does recording start?", options: ["When you press Record", "Once the coachee agrees on their phone", "Automatically at session time"], answer: 1, why: "Consent comes first, every time. It also protects the trust you are building." } },
    { title: "Let the notes write themselves", body: "After the session you get a summary, key moments and suggested next steps. Edit what you like, keep what is useful.", to: "/sessions", toLabel: "See sessions" },
    { title: "Close with one experiment", body: "End by agreeing one small thing to try before next time. It goes into their app with a reminder.", check: { q: "Why finish with one experiment?", options: ["It fills the time", "Change happens between sessions, and a small action carries it", "The system requires it"], answer: 1, why: "Most of the change happens between sessions. One clear action is far likelier to be done than a long list." } },
  ] },
  { id: "between", title: "Between sessions", minutes: 3, icon: "✉", blurb: "Stay present without the extra work.", steps: [
    { title: "Start from Today", body: "Today shows who needs you: a quiet coachee, a missed experiment, a goal that has not moved. Act on one and move on.", to: "/dashboard", toLabel: "Open Today" },
    { title: "Message and share", body: "Chat with coachees in Messages. Share articles, exercises and activities from Resources, and see whether they opened them.", to: "/messages", toLabel: "Open Messages" },
    { title: "Hear what others notice", body: "Ask a few colleagues for a short view on the coachee's change. You see it alongside their own scores.", check: { q: "What does the stakeholder view add?", options: ["Extra admin", "Evidence from outside the coachee's own view", "A replacement for coaching"], answer: 1, why: "Self-scores alone can mislead. What others notice is the proof sponsors trust most." } },
  ] },
  { id: "assess", title: "Assessments and results", minutes: 3, icon: "❖", blurb: "Measure, then show the change.", steps: [
    { title: "Send an assessment", body: "Pick a questionnaire, send it to the coachee, and read the result when they finish. Use it to open a session, not to replace one.", to: "/assessments", toLabel: "Open Assessments" },
    { title: "See change over time", body: "Each coachee's journey page charts confidence, experiments kept and what changed at work.", to: "/coachees", toLabel: "Open a coachee" },
    { title: "Share a one-page result", body: "Make a progress page for the coachee or a sponsor. You choose exactly what is on it and who sees it.", check: { q: "Who decides what a sponsor sees?", options: ["The system", "You and the coachee, item by item", "The sponsor"], answer: 1, why: "You choose what goes on the page. The coachee agrees before anything is shared." } },
  ] },
  { id: "practice", title: "Sam and your own growth", minutes: 3, icon: "◈", blurb: "Rehearse with the voice partner and grow your craft.", steps: [
    { title: "Rehearse with Sam", body: "Sam is a voice practice partner. Try a difficult conversation out loud, then read the feedback.", to: "/practice", toLabel: "Open Grow as a coach" },
    { title: "Check your competencies", body: "Rate yourself against the coaching competencies and see where to work next.", to: "/competencies", toLabel: "Open competencies" },
    { title: "Read what coachees say", body: "After sessions coachees can rate how it went. Feedback shows your average and what stands out.", to: "/feedback", toLabel: "Open feedback" },
  ] },
  { id: "run", title: "Run your practice", minutes: 2, icon: "⚙", blurb: "Insights, invoices, settings, your phone.", steps: [
    { title: "See the whole practice", body: "Insights shows sessions held, experiments kept and confidence change across all coachees.", to: "/insights", toLabel: "Open Insights" },
    { title: "Invoice if you want to", body: "Turn invoicing on per coachee. When it is off, nothing about money appears for them.", to: "/billings", toLabel: "Open Billings" },
    { title: "Put it on your phone", body: "Add Huvoxa to your home screen so it opens like any other app.", to: "/install", toLabel: "Get the app", check: { q: "Do you need an app store to install?", options: ["Yes", "No, add it to your home screen from the browser"], answer: 1, why: "It installs straight from your browser in a few taps." } },
  ] },
];

export const COACH_FAQ: Faq[] = [
  { q: "How do I add a coachee?", a: "Open Coachees, add a name and email, then send their personal link.", to: "/coachees", toLabel: "Open Coachees", words: "add new client invite onboard start" },
  { q: "How do I record a session?", a: "Open Record. The coachee agrees on their own phone first. Nothing records until they do.", to: "/record", toLabel: "Open Record", words: "recording audio transcript consent notes" },
  { q: "Where are my session notes?", a: "Each session has a summary, key moments and next steps. Open the coachee, then the session.", to: "/sessions", toLabel: "Open sessions", words: "summary notes transcript" },
  { q: "How do I send an assessment?", a: "Open Assessments, choose a questionnaire and send it to the coachee.", to: "/assessments", toLabel: "Open Assessments", words: "questionnaire test 360 survey send" },
  { q: "How do I share results with a sponsor?", a: "Make a progress page from the coachee's profile. Choose what goes on it. The coachee agrees first.", to: "/coachees", toLabel: "Open Coachees", words: "sponsor hr report share manager proof" },
  { q: "How do I get a coachee's view from colleagues?", a: "Ask a few colleagues for a short view. It shows beside the coachee's own scores.", to: "/coachees", toLabel: "Open Coachees", words: "stakeholder 360 feedback others notice" },
  { q: "What is Sam?", a: "A voice practice partner. Rehearse a hard conversation out loud and get feedback.", to: "/practice", toLabel: "Meet Sam", words: "ai voice rehearsal roleplay practice" },
  { q: "How do I share a resource?", a: "Open Resources, pick an item and share it with a coachee. You can see if they opened it.", to: "/resources", toLabel: "Open Resources", words: "library article exercise share activity" },
  { q: "How do I turn invoicing on?", a: "Open the coachee, then Invoice details, and tick that you invoice them.", to: "/billings", toLabel: "Open Billings", words: "invoice bill payment money" },
  { q: "What are credits?", a: "Credits power the AI features such as notes and Sam. The pill at the top shows what is left.", to: "/billing", toLabel: "Open credits", words: "credit ai cost top up buy" },
  { q: "How do I see what coachees think of me?", a: "Coachees rate sessions. Open Coachee feedback for averages and highlights.", to: "/feedback", toLabel: "Open feedback", words: "rating review score feedback" },
  { q: "How do I install it on my phone?", a: "Open Get the app and follow the three taps for your phone.", to: "/install", toLabel: "Get the app", words: "install home screen ios android pwa" },
  { q: "How do I work with other coaches?", a: "Team lets you share a space with colleagues in your practice.", to: "/team", toLabel: "Open Team", words: "team colleague supervisor share" },
  { q: "Where do I change my details or reminders?", a: "Settings holds your profile, reminders and preferences.", to: "/settings", toLabel: "Open Settings", words: "profile password notifications reminder" },
];

export const COACH_SCRIPT: Scene[] = [
  { t: "0:00", say: "Welcome to Huvoxa Coach. In about two minutes, here is how it fits into your week.", show: "Logo, then the Today screen." },
  { t: "0:10", say: "Start with Today. It shows who needs you right now: a coachee who has gone quiet, an experiment that was missed, a goal that has not moved. One tap and you are in.", show: "Today with three signals; tap one." },
  { t: "0:30", say: "Adding a coachee takes a minute. A name, an email, and they get their own personal link. No password, no download. It opens straight to their phone app.", show: "Add coachee, send link, phone mockup opening." },
  { t: "0:50", say: "In the session, press Record. The coachee agrees on their own phone first, and nothing is recorded until they do. Afterwards you get a summary, the key moments and suggested next steps. Edit what you like.", show: "Record screen, consent on phone, summary appearing." },
  { t: "1:15", say: "End every session with one small experiment. It goes into the coachee's app with a reminder, so the work carries on between sessions, where most of the change happens.", show: "Experiment created, then in the coachee phone." },
  { t: "1:30", say: "Send assessments and resources in a tap, and see whether they were opened. Ask a few colleagues what they notice, and see it next to the coachee's own scores.", show: "Assessments, Resources, stakeholder view." },
  { t: "1:48", say: "When a sponsor wants proof, make a one-page result. You choose what is on it, and the coachee agrees before it is shared.", show: "Sponsor results page." },
  { t: "2:03", say: "And for you: rehearse a tough conversation with Sam, your voice practice partner, and see what coachees say about your sessions.", show: "Sam dot cloud, feedback average." },
  { t: "2:18", say: "That is it. Open Learn the app any time to explore, one short step at a time. Happy coaching.", show: "Learn page, end card with logo." },
];

/* ----------------------------- COACHEE ----------------------------- */
export const COACHEE_MODULES: Module[] = [
  { id: "week", title: "Your week in two minutes", minutes: 2, icon: "◧", blurb: "What to look at, and what to do.", steps: [
    { title: "Home shows this week", body: "Open Home. It shows your next session, anything to complete before it, and your one experiment.", to: "home", toLabel: "Open Home" },
    { title: "One experiment at a time", body: "Your experiment is one small thing to try. Mark how it went. Even \"did not manage\" is useful to talk about.", check: { q: "What if you did not manage the experiment?", options: ["Hide it", "Mark it and bring it to your coach", "Nothing, it is wasted"], answer: 1, why: "What got in the way is often the most useful thing to talk about." } },
    { title: "Add to your phone", body: "Add this app to your home screen so it opens in one tap.", to: "settings", toLabel: "Open Settings" },
  ] },
  { id: "journey", title: "See your progress", minutes: 2, icon: "◈", blurb: "Goal, confidence and what is changing.", steps: [
    { title: "Your goal", body: "My journey keeps your goal at the top, so you always know what this is for.", to: "journey", toLabel: "Open My journey" },
    { title: "Confidence over time", body: "Update how confident you feel now and then. The line shows you moving, which is easy to miss from the inside.", check: { q: "Why update your confidence score?", options: ["Your coach needs a number", "It shows your own movement over time", "It unlocks features"], answer: 1, why: "A trend shows progress you would not notice day to day." } },
    { title: "Ask others what they notice", body: "Invite a colleague to say what they see changing. It is the most convincing evidence of all.", to: "journey", toLabel: "See how" },
  ] },
  { id: "sam", title: "Practise with Sam", minutes: 3, icon: "◉", blurb: "Rehearse out loud before the real thing.", steps: [
    { title: "Pick a situation", body: "Open Practice and choose a conversation you are nervous about. Sam plays the other person.", to: "practice", toLabel: "Open Practice" },
    { title: "Bring your slides", body: "Upload a presentation. Sam jumps to the slide she is discussing and shows key points on the right.", check: { q: "What happens when you upload a deck?", options: ["Sam reads it silently", "Sam talks it through and moves to the slide she is on", "It is sent to your coach"], answer: 1, why: "It is built for rehearsing a real presentation, slide by slide." } },
    { title: "Read the feedback", body: "After the call you see what worked and one thing to try next. It stays private unless you share it.", to: "practice", toLabel: "Open Practice" },
  ] },
  { id: "notes", title: "Notes and reflection", minutes: 2, icon: "✎", blurb: "Capture it while it is fresh.", steps: [
    { title: "Keep a notebook", body: "Jot down thoughts any time. Your coach only sees what you choose to share.", to: "notes", toLabel: "Open Notebook" },
    { title: "Reflect after a meeting", body: "Two minutes after a meeting that mattered. What did you do differently, and what happened?", to: "practice", toLabel: "Reflect on a meeting" },
    { title: "Prepare your next session", body: "Add the topics you want to cover. Your coach sees them before you meet.", to: "practice", toLabel: "Open Practice" },
  ] },
  { id: "library", title: "Your library and reports", minutes: 2, icon: "▤", blurb: "What your coach shared, and your results.", steps: [
    { title: "Your shelf", body: "Library holds articles, exercises and activities your coach picked for you.", to: "library", toLabel: "Open Library" },
    { title: "Your reports", body: "My reports keeps your progress report and any assessment results. You can add your own reports too.", to: "reports", toLabel: "Open My reports" },
    { title: "You decide what is shared", body: "Before your coach shares anything about you, you are asked. You can see exactly what it includes.", check: { q: "Who decides what is shared about you?", options: ["Your coach alone", "You agree first, and see what is included", "Your employer"], answer: 1, why: "Nothing is shared without your say-so." } },
  ] },
];

export const COACHEE_FAQ: Faq[] = [
  { q: "What do I do before my next session?", a: "Home lists anything to complete. In Practice you can add the topics you want to cover.", to: "home", toLabel: "Open Home", words: "prepare prep session agenda" },
  { q: "How do I log my experiment?", a: "On Home, mark how it went. A short note helps.", to: "home", toLabel: "Open Home", words: "experiment task action done" },
  { q: "How do I update my confidence?", a: "My journey has a confidence slider. Update it now and then.", to: "journey", toLabel: "Open My journey", words: "confidence score rating progress" },
  { q: "How do I practise a conversation?", a: "Open Practice, pick a situation and talk with Sam.", to: "practice", toLabel: "Open Practice", words: "sam rehearse role play voice call" },
  { q: "Can I practise my presentation?", a: "Yes. Upload your slides in Practice. Sam talks it through, jumps to each slide and shows key points.", to: "practice", toLabel: "Open Practice", words: "slides deck pdf upload present" },
  { q: "Who can see my notes?", a: "Only you, unless you choose to share a note with your coach.", to: "notes", toLabel: "Open Notebook", words: "private notebook share privacy" },
  { q: "How do I message my coach?", a: "Open Messages to chat with your coach.", to: "messages", toLabel: "Open Messages", words: "chat contact write" },
  { q: "Where are the things my coach shared?", a: "In Library, on your shelf.", to: "library", toLabel: "Open Library", words: "shelf resources articles exercises" },
  { q: "Where is my progress report?", a: "In My reports.", to: "reports", toLabel: "Open My reports", words: "report results assessment pdf" },
  { q: "How do I rate a session?", a: "Open Rate a session after you meet. It takes under a minute.", to: "rate", toLabel: "Rate a session", words: "feedback rate review" },
  { q: "How do I get reminders?", a: "Turn them on in Settings.", to: "settings", toLabel: "Open Settings", words: "notification push remind alert" },
  { q: "How do I put this on my phone?", a: "Open Settings and follow the add-to-home-screen steps.", to: "settings", toLabel: "Open Settings", words: "install home screen app ios android" },
  { q: "How do I delete my data?", a: "Settings has a Your data section where you can download or remove your information.", to: "settings", toLabel: "Open Settings", words: "privacy gdpr export remove" },
];

export const COACHEE_SCRIPT: Scene[] = [
  { t: "0:00", say: "Welcome. This is your coaching app. Here is a quick look, in about ninety seconds.", show: "Logo, then Home on a phone." },
  { t: "0:08", say: "Home shows your week: your next session, anything to do before it, and one experiment to try. That is all you need to look at.", show: "Home with experiment card." },
  { t: "0:25", say: "Try the experiment, then mark how it went. Even if it did not work, it gives you something useful to talk about.", show: "Experiment marked, note added." },
  { t: "0:38", say: "My journey keeps your goal in front of you and charts your confidence over time, so you can see yourself moving. You can also ask colleagues what they notice changing.", show: "Journey chart, invite colleague." },
  { t: "0:58", say: "In Practice, rehearse the conversation you are dreading. Sam plays the other person. Bring your slides, and she will talk you through them and jump to the slide she is on, with the key points beside it.", show: "Sam dot cloud, slide view with notes." },
  { t: "1:20", say: "Jot thoughts in your Notebook. Only you see them, unless you choose to share. Your coach's articles and exercises wait in your Library.", show: "Notebook, Library shelf." },
  { t: "1:35", say: "Nothing about you is shared without your say-so. And you can add this app to your home screen in a few taps.", show: "Share consent, install steps." },
  { t: "1:48", say: "That is it. Open Learn the app any time. Enjoy the work.", show: "Learn page, end card." },
];
