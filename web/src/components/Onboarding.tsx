import { useEffect, useState } from "react";

const SEEN = "annie-onboarded";
const seen = () => { try { return !!localStorage.getItem(SEEN); } catch { return true; } };

/** The splash and onboarding, once, for someone new and not signed in. `signedIn` is null until we know. */
export function Onboarding({ signedIn }: { signedIn: boolean | null }) {
  const [done, setDone] = useState(seen);
  useEffect(() => {
    if (done) return;
    const finish = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.annie !== "onboarding") return;
      try { localStorage.setItem(SEEN, "1"); } catch { /* private window: it shows again next time */ }
      if (e.data.go === "google") location.href = "/auth/google";
      else setDone(true);
    };
    addEventListener("message", finish);
    return () => removeEventListener("message", finish);
  }, [done]);
  if (done || signedIn !== false) return null;
  return <iframe src="/onboarding/index.html" title="Meet Annie" className="fixed inset-0 z-[200] h-full w-full border-0" />;
}
