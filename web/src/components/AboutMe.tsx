import { useEffect, useState } from "react";
import { loadAbout, saveAbout, saveName, STATES, type About } from "./profile";

type Key = "name" | keyof About;
const ROWS: Array<[Key, string, string]> = [
  ["name", "Name", "What Annie calls you"],
  ["state", "State", "For weather, places and events near you"],
  ["city", "City", "For weather, places and times"],
  ["cinema", "Favourite cinema", "Where she looks for tickets first"],
];

/** Suggestions for a state box; anyone outside Nigeria can still type their own. */
export const StateList = () => <datalist id="annie-states">{STATES.map((s) => <option key={s} value={s} />)}</datalist>;

/** What Annie calls you, where you are and where you like to watch films: what is set, and a field only while it is being changed. */
export function AboutMe({ name, onNamed }: { name: string; onNamed: (name: string) => void }) {
  const [about, setAbout] = useState<About | null>(null);
  const [editing, setEditing] = useState<Key | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { void loadAbout().then((b) => b && setAbout(b)); }, []);
  if (!about) return null;
  const save = async () => {
    if (!editing) return;
    const value = text.trim();
    const problem = editing === "name" ? await saveName(value) : await saveAbout({ [editing]: value });
    if (problem) return setErr(problem);
    if (editing === "name") onNamed(value);
    else setAbout({ ...about, [editing]: value });
    setEditing(null);
  };
  const now = (key: Key) => (key === "name" ? name : about[key]) ?? "";
  const button = "min-h-[44px] shrink-0 rounded-full border border-[var(--a-edge)] px-[18px] text-[14px] font-extrabold";
  return (
    <section aria-labelledby="set-about" className="mt-8">
      <h2 id="set-about" className="px-2 pb-2.5 text-[19px] font-extrabold">About me</h2>
      <div className="rounded-[var(--a-r-card)] bg-[var(--a-card)]">
        {ROWS.filter(([key]) => key !== "state" || about.state !== undefined).map(([key, label, why]) => (
          <div key={key} className="border-t border-[var(--a-line)] py-3 pl-[18px] pr-3 first:border-t-0">
            {editing === key ? (
              <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
                <input autoFocus value={text} maxLength={key === "name" ? 40 : 60} list={key === "state" ? "annie-states" : undefined} aria-label={label} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setEditing(null)} className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[var(--a-edge)] bg-transparent px-4 text-[16px] font-semibold" />
                <button type="submit" className={`${button} bg-[var(--a-inv)] text-[var(--a-on)]`}>Save</button>
              </form>
            ) : (
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-extrabold">{now(key) || label}</div>
                  <div className="text-[14px] font-semibold text-[var(--a-mute)]">{now(key) ? label : why}</div>
                </div>
                <button type="button" className={button} onClick={() => { setErr(""); setText(now(key)); setEditing(key); }}>{now(key) ? "Change" : "Add"}</button>
              </div>
            )}
          </div>
        ))}
        <StateList />
        {err && <p role="alert" className="px-[18px] pb-3 text-[13.5px] font-bold text-[var(--a-err)]">{err}</p>}
      </div>
    </section>
  );
}
