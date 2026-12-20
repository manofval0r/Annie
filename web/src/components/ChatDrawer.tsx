import { PlanUsage } from "./PlanUsage";
import { forwardRef, useMemo, useState } from "react";
import { BookmarkX, Download, Layers, Search, Square, Trash2, Copy } from "lucide-react";
import { ChatDial } from "./ChatDial";
import type { ChatTurnAnchor } from "./ChatTickNav";

/**
 * The chat drawer. It sits behind the page, and opening it pushes the whole page down, so the messages stay
 * in view below while you turn the dial. Find narrows the dial to what matches.
 */
interface ChatDrawerProps {
  open: boolean;
  turns: ChatTurnAnchor[];
  activeId: string | null;
  onJump: (id: string, instant: boolean) => void;
  group: string;
  onGroup: (g: string) => void;
  foldFillers: boolean;
  onFold: () => void;
  onClean: () => void;
  onExport: () => void;
  onCopy: () => void;
  onSearch: () => void;
  onStop: () => void;
  busy: boolean;
}

const tool = "flex min-h-[72px] flex-1 flex-col items-center justify-center gap-1 rounded-[var(--a-r-card)] bg-[var(--a-card)] text-[12.5px] font-extrabold transition-colors hover:bg-[var(--a-mod)] disabled:opacity-40";

export const ChatDrawer = forwardRef<HTMLDivElement, ChatDrawerProps>(function ChatDrawer(p, ref) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const w = q.trim().toLowerCase();
    if (!w) return p.turns;
    const hit = p.turns.filter((t) => `${t.prompt} ${t.replyPreview} ${t.group ?? ""}`.toLowerCase().includes(w));
    return hit.length ? hit : p.turns;
  }, [q, p.turns]);
  const none = q.trim() !== "" && shown === p.turns && !p.turns.some((t) => `${t.prompt} ${t.replyPreview}`.toLowerCase().includes(q.trim().toLowerCase()));
  const activeGroup = p.turns.find((t) => t.id === p.activeId)?.group ?? "General";

  return (
    <div ref={ref} inert={!p.open} className={`absolute inset-x-0 top-0 z-0 bg-[var(--a-bar)] px-3 pb-4 pt-[72px] text-[var(--a-ink)] ${p.open ? "" : "invisible"}`} aria-label="This chat" role="region">
      <label className="mx-auto flex min-h-[50px] w-full max-w-[560px] items-center gap-2.5 rounded-full bg-[var(--a-card)] px-4 text-[var(--a-mute)] focus-within:ring-2 focus-within:ring-[var(--a-edge)]" style={{ marginRight: "auto" }}>
        <Search className="h-[20px] w-[20px] shrink-0" strokeWidth={2.1} />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find something you said"
          aria-label="Find in this chat"
          className="min-h-[50px] flex-1 bg-transparent text-[16px] font-semibold text-[var(--a-ink)] outline-none placeholder:text-[var(--a-mute)]"
        />
        <span className="whitespace-nowrap text-[13px] font-extrabold" aria-live="polite">{q.trim() ? (none ? "Nothing" : `${shown.length} found`) : ""}</span>
      </label>
      <div className="mt-4">
        <ChatDial key={shown.length + (shown[0]?.id ?? "")} turns={shown} activeId={p.activeId} onJump={p.onJump} />
      </div>
      <div className="mx-auto mt-1 grid w-full max-w-[560px] grid-cols-4 gap-1.5 sm:flex">
        <button type="button" className={tool} onClick={p.onSearch}><Search className="h-6 w-6" strokeWidth={2.1} />Jump to</button>
        <button type="button" className={tool} onClick={p.onExport}><Download className="h-6 w-6" strokeWidth={2.1} />Export</button>
        <button type="button" className={tool} onClick={p.onCopy}><Copy className="h-6 w-6" strokeWidth={2.1} />Copy</button>
        <button type="button" className={`${tool} ${p.group !== "All" ? "!bg-[var(--a-inv)] !text-[var(--a-on)]" : ""}`} onClick={() => p.onGroup(p.group === "All" ? activeGroup : "All")} aria-pressed={p.group !== "All"} title="Show only this subject">
          <Layers className="h-6 w-6" strokeWidth={2.1} />{p.group === "All" ? "Only this" : "Show all"}
        </button>
        <button type="button" className={`${tool} ${p.foldFillers ? "" : "!bg-[var(--a-inv)] !text-[var(--a-on)]"}`} onClick={p.onFold} aria-pressed={!p.foldFillers}>
          <BookmarkX className="h-6 w-6" strokeWidth={2.1} />{p.foldFillers ? "Small talk off" : "Small talk on"}
        </button>
        <button type="button" className={tool} onClick={p.onClean}><Trash2 className="h-6 w-6" strokeWidth={2.1} />Clean page</button>
        <button type="button" className={`${tool} text-[var(--a-err)]`} onClick={p.onStop} disabled={!p.busy}><Square className="h-6 w-6" strokeWidth={2.1} />Stop</button>
      </div>
      {p.open && <div className="mx-auto mt-3 w-full max-w-[560px]" style={{ marginRight: "auto" }}><PlanUsage compact /></div>}
    </div>
  );
});
