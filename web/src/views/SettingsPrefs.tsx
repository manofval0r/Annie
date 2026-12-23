import { CatToggle } from "../components/CatParts";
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
                <CatToggle on={q.enabled} label="Quiet hours" onChange={() => change({ enabled: !q.enabled })} />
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

      <SavedLogins />
    </>
  );
}

/** Where you are and where you like to watch films: what is set, and a field only while it is being changed. */
function AboutMe() {
  const [about, setAbout] = useState<{ city: string; cinema: string } | null>(null);
  const [editing, setEditing] = useState<"city" | "cinema" | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/about")
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => b && setAbout({ city: b.city ?? "", cinema: b.cinema ?? "" }))
      .catch(() => {});
  }, []);
  if (!about) return null;
  const save = async () => {
    if (!editing) return;
    const next = { ...about, [editing]: text.trim() };
    const ok = await fetch("/api/about", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) }).then((r) => r.ok).catch(() => false);
    if (!ok) return setErr("Couldn’t save. Try again.");
    setAbout(next);
    setEditing(null);
  };
  const button = "min-h-[44px] shrink-0 rounded-full border border-[var(--a-edge)] px-[18px] text-[14px] font-extrabold";
  return (
    <section aria-labelledby="set-about" className="mt-8">
      <h2 id="set-about" className="px-2 pb-2.5 text-[19px] font-extrabold">About me</h2>
      <div className="rounded-[var(--a-r-card)] bg-[var(--a-card)]">
        {([["city", "City", "For weather, places and times"], ["cinema", "Favourite cinema", "Where she looks for tickets first"]] as const).map(([key, label, why]) => (
          <div key={key} className="border-t border-[var(--a-line)] py-3 pl-[18px] pr-3 first:border-t-0">
            {editing === key ? (
              <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
                <input autoFocus value={text} maxLength={80} aria-label={label} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setEditing(null)} className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[var(--a-edge)] bg-transparent px-4 text-[16px] font-semibold" />
                <button type="submit" className={`${button} bg-[var(--a-inv)] text-[var(--a-on)]`}>Save</button>
              </form>
            ) : (
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-extrabold">{about[key] || label}</div>
                  <div className="text-[14px] font-semibold text-[var(--a-mute)]">{about[key] ? label : why}</div>
                </div>
                <button type="button" className={button} onClick={() => { setErr(""); setText(about[key]); setEditing(key); }}>{about[key] ? "Change" : "Add"}</button>
              </div>
            )}
          </div>
        ))}
        {err && <p role="alert" className="px-[18px] pb-3 text-[13.5px] font-bold text-[var(--a-err)]">{err}</p>}
      </div>
    </section>
  );
}
