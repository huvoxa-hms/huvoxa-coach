/** Video scripts. The guides live in guides.ts. The words here are what the voice-over says; keep them in step with the doc. */
export type Scene = { t: string; say: string; show: string };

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
