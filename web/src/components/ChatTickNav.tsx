import { useState } from "react";

export interface ChatTurnAnchor {
  id: string;
  prompt: string;
  replyPreview: string;
  timestamp: string;
  group?: string;
  channel?: string;
  isMajor?: boolean;
  /** Small talk: a short notch on the dial. */
  minor?: boolean;
}

interface ChatTickNavProps {
  turns: ChatTurnAnchor[];
  activeId: string | null;
  onJump: (id: string) => void;
}

/**
 * Right-edge minimalist tick-bar chat navigator.
 * Replaces the native scrollbar with crisp horizontal chrome ticks; hovering any tick
 * reveals a floating preview card of that turn so users can jump straight back to it.
 */
function cleanPreviewText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, "[code]")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function ChatTickNav({ turns, activeId, onJump }: ChatTickNavProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (turns.length === 0) return null;

  const hoveredTurn = turns.find((t) => t.id === hoveredId) ?? null;

  return (
    <aside
      aria-label="Conversation jump navigator"
      onMouseLeave={() => setHoveredId(null)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setHoveredId(null);
      }}
      className="fixed right-3 top-1/2 z-30 hidden -translate-y-1/2 items-center gap-3 sm:flex"
    >
      {/* Floating Hover Preview Card */}
      {hoveredTurn && (
        <div
          id="chat-tick-preview"
          role="tooltip"
          className="w-72 rounded-2xl border border-[var(--a-mute)]/25 bg-[var(--a-card)]/95 p-3.5 text-left shadow-2xl backdrop-blur-md"
        >
          <div className="line-clamp-2 text-[13.5px] font-bold leading-snug text-[var(--a-ink)]">
            {hoveredTurn.prompt}
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11.5px] font-semibold text-[var(--a-mute)]">
            <span>{hoveredTurn.timestamp}</span>
            {hoveredTurn.group && hoveredTurn.group !== "General" && <span>· {hoveredTurn.group}</span>}
            {hoveredTurn.channel && hoveredTurn.channel !== "web" && (
              <span className="capitalize">· via {hoveredTurn.channel}</span>
            )}
          </div>
          {hoveredTurn.replyPreview && (
            <div className="mt-2 line-clamp-2 text-[12.5px] leading-relaxed text-[var(--a-ink)]">
              {cleanPreviewText(hoveredTurn.replyPreview)}
            </div>
          )}
        </div>
      )}

      {/* Minimalist Horizontal Ticks */}
      <div className="no-scrollbar flex max-h-[70vh] flex-col items-end gap-1.5 overflow-y-auto rounded-full bg-[var(--a-bg)]/70 px-1.5 py-2.5 backdrop-blur-sm">
        {turns.map((turn) => {
          const isActive = turn.id === activeId;
          const isHovered = turn.id === hoveredId;
          return (
            <button
              key={turn.id}
              type="button"
              onMouseEnter={() => setHoveredId(turn.id)}
              onFocus={() => setHoveredId(turn.id)}
              onBlur={() => setHoveredId(null)}
              onClick={() => onJump(turn.id)}
              aria-describedby={isHovered ? "chat-tick-preview" : undefined}
              aria-label={`Jump to: ${turn.prompt.slice(0, 60)}`}
              className="group flex h-4 w-7 items-center justify-end focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--a-ink)]"
            >
              <span
                className={`block rounded-full transition-all duration-150 ${
                  turn.isMajor ? "h-[2.5px]" : "h-[1.5px]"
                } ${
                  isActive
                    ? "w-5 bg-[var(--a-inv)]"
                    : isHovered
                      ? "w-4 bg-[var(--a-ink)]"
                      : turn.isMajor
                        ? "w-3.5 bg-[var(--a-ink)]/65 group-hover:w-4 group-hover:bg-[var(--a-inv)]"
                        : "w-2 bg-[var(--a-mute)]/35 group-hover:w-4 group-hover:bg-[var(--a-ink)]"
                }`}
              />
            </button>
          );
        })}
      </div>
    </aside>
  );
}
