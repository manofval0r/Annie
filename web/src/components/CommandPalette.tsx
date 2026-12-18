import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search } from "lucide-react";

export interface CommandItem {
  id: string;
  label: string;
  group: "Navigate" | "Actions" | "Quick Prompts";
  hint?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
}

export function CommandPalette({ open, onClose, items }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.label.toLowerCase().includes(q) ||
        it.group.toLowerCase().includes(q) ||
        (it.hint && it.hint.toLowerCase().includes(q))
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === "Enter" && filtered[selectedIdx]) {
      e.preventDefault();
      filtered[selectedIdx].onSelect();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="cmdk-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[14vh] backdrop-blur-sm"
        >
          <motion.div
            key="cmdk-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.16, ease: [0.05, 0.7, 0.1, 1] }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--a-mute)]/25 bg-[var(--a-bar)] shadow-2xl"
          >
            <div className="flex items-center gap-2.5 border-b border-[var(--a-mute)]/15 px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[var(--a-mute)]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a page, run an action, or ask Annie..."
                className="min-w-0 flex-1 bg-transparent text-[14.5px] font-semibold text-[var(--a-ink)] placeholder-[var(--a-mute)] outline-none"
              />
              <kbd className="rounded border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--a-mute)]">
                ESC
              </kbd>
            </div>

            <div className="annie-scroll max-h-[52vh] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="px-3 py-6 text-center text-[13px] text-[var(--a-mute)]">No matching commands.</div>
              ) : (
                filtered.map((it, idx) => {
                  const active = idx === selectedIdx;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => {
                        it.onSelect();
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        active ? "bg-[var(--a-card)] text-[var(--a-ink)]" : "text-[var(--a-ink)] hover:bg-[var(--a-card)]/60"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13.5px] font-bold">{it.label}</div>
                        {it.hint && <div className="truncate text-[11.5px] text-[var(--a-mute)]">{it.hint}</div>}
                      </div>
                      <span className="shrink-0 rounded-md border border-[var(--a-mute)]/15 bg-[var(--a-bg)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--a-mute)]">
                        {it.group}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
