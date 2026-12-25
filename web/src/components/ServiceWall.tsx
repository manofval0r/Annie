import { useEffect, useState, type ReactNode } from "react";
import { Banknote, CalendarRange, Globe, MapPin, Newspaper, Search, Sparkles, Sun, Ticket, Brain, type LucideIcon } from "lucide-react";

export interface Service {
  id: "google" | "github" | "discord" | "calendar" | "treg" | "tools" | "friends";
  name: string;
  line: string;
  connected: boolean;
  /** What the server's code and permissions let her do with it. */
  can: string;
  /** The connect or disconnect controls. */
  body: ReactNode;
  onOpen?: () => void;
}

// Each service has its own colour, connected or not: that is how the wall is read.
const COLOUR: Record<Service["id"], string> = { google: "#1C4587", github: "#24292F", discord: "#454FBF", calendar: "#F1E7D8", treg: "#8A5A0B", tools: "#17433A", friends: "#8A3B2A" };

const BUILT_IN: Array<[name: string, line: string, prompt: string, colour: string, Icon: LucideIcon]> = [
  ["Daily brief", "Your day in one go", "Brief me for today", "#B4540A", Sun],
  ["Plan my week", "Free time and clashes", "Plan my week", "#5B3A8E", CalendarRange],
  ["Web browser", "Reads pages for you", "Browse https://news.ycombinator.com", "#0F5E73", Globe],
  ["Web search", "Finds and sums up", "Search the web for free things to do this weekend", "#2F5D9E", Search],
  ["Tables and seats", "Books only when you say", "Check available seats for Dune tonight", "#9B2C48", Ticket],
  ["Currency", "Over 160 of them", "Convert $250 to NGN", "#1F6B45", Banknote],
  ["News", "The topics you pick", "Any interesting news?", "#3D4652", Newspaper],
  ["Places and routes", "What's near, how long", "Find a pharmacy nearby", "#4E6B1F", MapPin],
  ["Memory", "What you told her", "What do you remember about me?", "#6D3A6E", Brain],
  ["Look things up", "Facts and food labels", "Look up Lisbon", "#7A4A2B", Sparkles],
];

/** Everything she can reach, as one wall of blocks: what you connect, then what is already there. */
export function ServiceWall({ services, onTry }: { services: Service[]; onTry: (prompt: string) => void }) {
  const [openId, setOpenId] = useState<Service["id"] | null>(null);
  const open = services.find((s) => s.id === openId);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenId(null); };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []);
  return (
    <>
      <div className="overflow-hidden rounded-[26px]">
        <div className="grid grid-cols-2 sm:grid-cols-4">
          {services.map((s, i) => {
            const wide = i === 0;
            return (
              <button data-ledge key={s.id} type="button" onClick={() => { s.onOpen?.(); setOpenId(s.id); }}
                className={`group relative flex min-h-[210px] flex-col items-start overflow-hidden p-4 text-left ${wide ? "col-span-2" : ""}`}
                style={{ background: COLOUR[s.id], color: s.id === "calendar" ? "#1B1E26" : "#fff" }}>
                <b className="relative z-[1] text-[21px] font-black leading-tight">{s.name}</b>
                <span className="relative z-[1] mt-0.5 text-[13px] opacity-80">{s.line}</span>
                <img src={`/services/${s.id}.svg`} alt="" className={`pointer-events-none absolute bottom-9 right-2 max-h-[104px] transition-transform duration-300 group-hover:-translate-y-1.5 motion-reduce:transform-none ${wide ? "w-[48%]" : "w-[66%]"}`} />
                <span className="relative z-[1] mt-auto flex items-center gap-1.5 text-[12px] font-extrabold">
                  {s.connected ? <><i className="size-2 rounded-full bg-[#4ADE80]" />Connected</> : "Connect +"}
                </span>
              </button>
            );
          })}
        </div>
        <h2 className="bg-[var(--a-card)] px-4 py-3 text-[13px] font-extrabold text-[var(--a-mute)]">Already built in. Tap one to try it.</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5">
          {BUILT_IN.map(([name, line, prompt, colour, Icon]) => (
            <button data-ledge key={name} type="button" onClick={() => onTry(prompt)} className="group relative flex min-h-[132px] flex-col items-start overflow-hidden p-3.5 text-left text-white" style={{ background: colour }}>
              <b className="relative z-[1] text-[15px] font-black leading-tight">{name}</b>
              <span className="relative z-[1] mt-0.5 text-[12px] opacity-80">{line}</span>
              <Icon aria-hidden="true" strokeWidth={1.6} className="absolute -bottom-3 -right-2 size-[84px] opacity-35 transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110 motion-reduce:transform-none" />
            </button>
          ))}
        </div>
      </div>
      {open && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 sm:items-center" onClick={() => setOpenId(null)}>
          <div role="dialog" aria-modal="true" aria-label={open.name} onClick={(e) => e.stopPropagation()} className="max-h-[85dvh] w-full max-w-[460px] overflow-y-auto rounded-t-[26px] bg-[var(--a-card)] p-4 sm:rounded-[26px]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[20px] font-black text-[var(--a-ink)]">{open.name}</h3>
                <p className="mt-1 text-[13px] text-[var(--a-mute)]">{open.can}</p>
              </div>
              <button type="button" autoFocus onClick={() => setOpenId(null)} className="min-h-[44px] rounded-[10px] px-3 text-[13px] font-extrabold text-[var(--a-ink)]">Close</button>
            </div>
            <div className="mt-3 space-y-3">{open.body}</div>
          </div>
        </div>
      )}
    </>
  );
}
