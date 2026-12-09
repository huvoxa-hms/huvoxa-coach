"use client";
import { useEffect, useState } from "react";

type Evt = Event & { prompt: () => Promise<void> };

/** Offers to add the page to the home screen. One-tap on Chrome and Edge, a short instruction on iPhone Safari. */
export default function InstallHint() {
  const [evt, setEvt] = useState<Evt | null>(null);
  const [ios, setIos] = useState(false);
  const [standalone, setStandalone] = useState(true);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    setStandalone(window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const h = (e: Event) => { e.preventDefault(); setEvt(e as Evt); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  if (standalone || closed || (!evt && !ios)) return null;
  return (
    <div className="panel" role="note">
      <h2>Keep it on your phone</h2>
      {evt ? <button className="btn" type="button" onClick={async () => { await evt.prompt(); setClosed(true); }}>Add to home screen</button>
        : <p className="note">Tap the Share button in Safari, then Add to Home Screen.</p>}
      <button className="btn ghost" type="button" onClick={() => setClosed(true)} style={{ marginTop: 8 }}>Not now</button>
    </div>
  );
}
