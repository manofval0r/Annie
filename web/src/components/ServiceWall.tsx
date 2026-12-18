import { useEffect, useState, type ReactNode } from "react";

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

const COLOUR: Record<Service["id"], string> = { google: "#1C4587", github: "#101820", discord: "#454FBF", calendar: "#F1E7D8", treg: "#101820", tools: "#17433A", friends: "#8A3B2A" };

/** Services as a wall of blocks, each drawn for its service: connected in colour, not connected only an outline. */
export function ServiceWall({ services }: { services: Service[] }) {
  const [openId, setOpenId] = useState<Service["id"] | null>(null);
  const open = services.find((s) => s.id === openId);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenId(null); };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []);
  return (
    <>
      <div className="grid grid-cols-2 overflow-hidden rounded-[18px]">
        {services.map((s, i) => (
          <button key={s.id} type="button" onClick={() => { s.onOpen?.(); setOpenId(s.id); }}
            className={`relative flex min-h-[200px] flex-col items-start overflow-hidden p-4 text-left ${i === 0 ? "col-span-2" : ""} ${s.connected ? "" : "text-[var(--a-ink)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--a-mute)_35%,transparent)]"}`}
            style={s.connected ? { background: COLOUR[s.id], color: s.id === "calendar" ? "#1B1E26" : "#fff" } : undefined}>
            <b className="relative z-[1] text-[20px] font-black">{s.name}</b>
            <span className="relative z-[1] text-[13px] opacity-80">{s.line}</span>
            <img src={`/services/${s.id}.svg`} alt="" className={`pointer-events-none absolute ${i === 0 ? "bottom-1 right-1 w-[46%] max-w-[260px]" : "bottom-10 right-2 w-[62%] max-w-[200px]"} ${s.connected ? "" : "opacity-40 grayscale"}`} />
            <span className="relative z-[1] mt-auto text-[12px] font-extrabold">{s.connected ? "Connected" : "Connect"}</span>
          </button>
        ))}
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
            <div className="mt-3">{open.body}</div>
          </div>
        </div>
      )}
    </>
  );
}
