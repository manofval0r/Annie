import { useCallback, useEffect, useRef, useState } from "react";
import { hourLabel, QuietDial } from "../components/QuietDial";
import { SavedLogins } from "../components/SecureLogin";

/**
 * Quiet hours and what goes in the morning brief. Both save as you change them: no Save button.
 * Server routes: GET and PUT /api/preferences/quiet-hours, GET /api/digest/preferences, POST /api/digest/feedback.
 */
type Quiet = { enabled: boolean; start: number; end: number; timezone: string };
type Saved = "idle" | "saving" | "saved" | "error";

const SECTIONS: Array<[string, string]> = [
  ["weather", "Weather"],
  ["schedule", "Your day"],
  ["inbox", "Mail"],
  ["holiday", "Holidays"],
  ["expenses", "Spending"],
];

const zone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos";
  } catch {
    return "Africa/Lagos";
  }
};

export function SettingsPrefs() {
  const [q, setQ] = useState<Quiet | null>(null);
  const [saved, setSaved] = useState<Saved>("idle");
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [briefErr, setBriefErr] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let live = true;
    fetch("/api/preferences/quiet-hours")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { timezone?: string; quietEnabled?: boolean; quietStart?: number; quietEnd?: number } | null) => {
        if (live && d) setQ({ enabled: Boolean(d.quietEnabled), start: d.quietStart ?? 22, end: d.quietEnd ?? 7, timezone: d.timezone || zone() });
      })
      .catch(() => {});
    fetch("/api/digest/preferences")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { preferences?: Array<{ section: string; muted: number; snoozedUntil: string | null }> } | null) => {
        if (!live || !d?.preferences) return;
        const o: Record<string, boolean> = {};
        for (const p of d.preferences) if (p.muted === 1 || (p.snoozedUntil && Date.parse(p.snoozedUntil) > Date.now())) o[p.section] = true;
        setOff(o);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const save = useCallback((next: Quiet) => {
    window.clearTimeout(timer.current);
    setSaved("saving");
    timer.current = window.setTimeout(async () => {
      try {
        const res = await fetch("/api/preferences/quiet-hours", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ timezone: next.timezone, quietEnabled: next.enabled, quietStart: next.start, quietEnd: next.end }),
        });
        if (!res.ok) throw new Error(String(res.status));
        setSaved("saved");
      } catch {
        setSaved("error");
      }
    }, 500);
  }, []);

  const change = (patch: Partial<Quiet>) => {
    if (!q) return;
    const next = { ...q, ...patch };
    setQ(next);
    save(next);
  };

  const flip = async (section: string) => {
    const muting = !off[section];
    setBriefErr(null);
    setOff((o) => ({ ...o, [section]: muting }));
    try {
      const res = await fetch("/api/digest/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section, action: muting ? "mute" : "unmute" }),
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      setOff((o) => ({ ...o, [section]: !muting }));
      setBriefErr("Couldn’t change that. Try again.");
    }
  };

  return (
    <>
      <AboutMe />
      <SavedLogins />
      <section aria-labelledby="set-quiet" className="mt-8">
        <h2 id="set-quiet" className="px-2 pb-2.5 text-[19px] font-extrabold">Quiet hours</h2>
        <div className="rounded-[var(--a-r-card)] bg-[var(--a-card)] p-4">
          {q ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-baseline gap-x-3 text-[34px] font-black leading-none tracking-[-0.04em]" aria-live="polite">
                  <span>{hourLabel(q.start)}</span>
                  <span className="text-[16px] font-bold tracking-normal text-[var(--a-mute)]">to</span>
                  <span>{hourLabel(q.end)}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={q.enabled}
                  aria-label="Quiet hours"
                  onClick={() => change({ enabled: !q.enabled })}
                  className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${q.enabled ? "bg-[#2FB58A]" : "bg-[var(--a-line)]"}`}
                >
                  <span className={`absolute left-1 top-1 h-6 w-6 rounded-full bg-[var(--a-ink)] transition-transform ${q.enabled ? "translate-x-6" : ""}`} />
                </button>
              </div>
              <QuietDial start={q.start} end={q.end} enabled={q.enabled} onChange={(s, e) => change({ start: s, end: e })} />
              <p className="mt-3 text-[14px] font-semibold leading-snug text-[var(--a-mute)]">
                Annie holds her news overnight and tells you in the morning.{" "}
                <span aria-live="polite" className="font-extrabold text-[var(--a-ink)]">
                  {saved === "saving" ? "Saving…" : saved === "saved" ? "Saved." : saved === "error" ? "Couldn’t save. Try again." : ""}
                </span>
              </p>
            </>
          ) : (
            <div className="py-6 text-center text-[14px] font-semibold text-[var(--a-mute)]">Loading your quiet hours…</div>
          )}
        </div>
      </section>

      <section aria-labelledby="set-brief" className="mt-8">
        <h2 id="set-brief" className="px-2 pb-2.5 text-[19px] font-extrabold">Your brief</h2>
        <div className="rounded-[var(--a-r-card)] bg-[var(--a-card)] p-4">
          <p className="px-1 pb-3 text-[14px] font-semibold text-[var(--a-mute)]">What she puts in it each morning.</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Brief sections">
            {SECTIONS.map(([key, label]) => {
              const on = !off[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => void flip(key)}
                  className={`min-h-[46px] rounded-full px-4 text-[14.5px] font-extrabold transition-[background-color,color,transform] active:scale-95 ${
                    on ? "bg-[var(--a-inv)] text-[var(--a-on)]" : "text-[var(--a-mute)] ring-1 ring-inset ring-[var(--a-line)]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {briefErr && <p className="mt-3 text-[13.5px] font-bold text-[var(--a-err)]" role="alert">{briefErr}</p>}
        </div>
      </section>
    </>
  );
}

/** Where she is and where she likes to watch films. Saves when you leave a field. */
function AboutMe() {
  const [about, setAbout] = useState<{ city: string; cinema: string } | null>(null);
  const [said, setSaid] = useState("");
  useEffect(() => {
    fetch("/api/about")
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => b && setAbout({ city: b.city ?? "", cinema: b.cinema ?? "" }))
      .catch(() => {});
  }, []);
  if (!about) return null;
  const save = () =>
    fetch("/api/about", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(about) })
      .then((r) => setSaid(r.ok ? "Saved" : "Couldn't save. Try again."))
      .catch(() => setSaid("Couldn't reach Annie. Try again."));
  return (
    <section aria-labelledby="set-about" className="mt-8">
      <h2 id="set-about" className="px-2 pb-2.5 text-[19px] font-extrabold">About me</h2>
      <div className="grid gap-3 rounded-[var(--a-r-card)] bg-[var(--a-card)] p-4 sm:grid-cols-2">
        {([["city", "City"], ["cinema", "Favourite cinema"]] as const).map(([key, label]) => (
          <label key={key} className="text-[13.5px] font-extrabold">
            {label}
            <input value={about[key]} maxLength={80} onChange={(e) => { setSaid(""); setAbout({ ...about, [key]: e.target.value }); }} onBlur={() => void save()} className="mt-1 min-h-[48px] w-full rounded-full border border-[var(--a-edge)] bg-transparent px-4 text-[16px] font-semibold" />
          </label>
        ))}
        <p role="status" className="min-h-[18px] px-1 text-[13px] font-bold text-[var(--a-mute)] sm:col-span-2">{said}</p>
      </div>
    </section>
  );
}
