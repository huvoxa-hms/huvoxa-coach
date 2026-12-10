/** Plain steps for putting the web app on a phone's home screen. Used by the install page and the coachee's home. */
export default function InstallGuide({ who }: { who: "coach" | "coachee" }) {
  return (
    <div className="grid">
      <div className="card"><span className="eyebrow">iPhone · Safari</span>
        <ol style={{ margin: "6px 0 0", paddingInlineStart: 18 }}><li>Open {who === "coach" ? "coach.huvoxa.io" : "your link"} in <b>Safari</b>.</li><li>Tap the <b>Share</b> button.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol></div>
      <div className="card"><span className="eyebrow">Android · Chrome</span>
        <ol style={{ margin: "6px 0 0", paddingInlineStart: 18 }}><li>Open {who === "coach" ? "coach.huvoxa.io" : "your link"} in <b>Chrome</b>.</li><li>Tap the <b>⋮</b> menu.</li><li>Tap <b>Install app</b> (or Add to Home screen).</li></ol></div>
      <div className="card"><span className="eyebrow">Face ID and fingerprint</span>
        <p style={{ margin: "6px 0 0" }}>{who === "coach"
          ? "In Settings, add a passkey. After that you sign in with Face ID, fingerprint or your device PIN, with no password."
          : "Your app opens straight from your home screen, protected by your phone's own lock (Face ID, fingerprint or PIN). Nobody else can open it without unlocking your phone."}</p></div>
    </div>
  );
}
