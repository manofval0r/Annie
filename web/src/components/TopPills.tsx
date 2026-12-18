import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search, Settings as Gear } from "lucide-react";
import { AnnieMascot } from "./AnnieMascot";

/**
 * Nothing is fixed across the top of the page. Two round buttons float over it, in one capsule at the
 * right: the menu, and Settings. They keep clear of content by sitting where the page has none.
 * Annie's mark and the search (Ctrl K) live in the menu, not in a bar.
 */
interface TopPillsProps {
  menuOpen: boolean;
  onMenu: () => void;
  onSettings: () => void;
  settingsActive: boolean;
}

export function TopPills({ menuOpen, onMenu, onSettings, settingsActive }: TopPillsProps) {
  return (
    <div
      className="fixed right-3 top-3 z-40 flex rounded-full bg-[var(--a-card)] text-[var(--a-ink)] md:right-5 md:top-4"
      style={{ boxShadow: "var(--a-shadow-float)" }}
    >
      <button
        type="button"
        onClick={onMenu}
        aria-label={menuOpen ? "Close menu" : "Open menu"}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        className="grid h-12 w-12 place-items-center rounded-full transition-colors hover:bg-[var(--a-ink)]/10 focus-visible:outline-2"
      >
        {/* Two lines that become a cross. */}
        <span className="relative block h-5 w-6" aria-hidden="true">
          <motion.span
            className="absolute left-0 top-[6px] h-[2.1px] w-6 rounded-full bg-current"
            animate={{ y: menuOpen ? 4 : 0, rotate: menuOpen ? 45 : 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
          />
          <motion.span
            className="absolute left-0 top-[14px] h-[2.1px] w-6 rounded-full bg-current"
            animate={{ y: menuOpen ? -4 : 0, rotate: menuOpen ? -45 : 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
          />
        </span>
      </button>
      <button
        type="button"
        onClick={onSettings}
        aria-label="Settings"
        aria-current={settingsActive ? "page" : undefined}
        className={`grid h-12 w-12 place-items-center rounded-full transition-colors hover:bg-[var(--a-ink)]/10 focus-visible:outline-2 ${
          settingsActive ? "bg-[var(--a-ink)]/12" : ""
        }`}
      >
        <motion.span whileTap={{ rotate: 70 }} transition={{ type: "spring", stiffness: 300, damping: 14 }} className="grid place-items-center">
          <Gear className="h-6 w-6" strokeWidth={2.1} />
        </motion.span>
      </button>
    </div>
  );
}

export interface MenuItem {
  id: string;
  label: string;
  hint?: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
}

interface MenuPanelProps {
  open: boolean;
  onClose: () => void;
  onSearch: () => void;
  busy: boolean;
  items: MenuItem[];
}

/** The menu opens from the pill, where the person's finger already is. Escape or a tap outside closes it. */
export function MenuPanel({ open, onClose, onSearch, busy, items }: MenuPanelProps) {
  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => first.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="scrim"
            className="fixed inset-0 z-30 bg-black/40 md:bg-black/20"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            key="panel"
            role="menu"
            aria-label="Menu"
            className="fixed right-3 top-[68px] z-40 w-[min(344px,calc(100vw-24px))] origin-top-right rounded-[var(--a-r-card)] bg-[var(--a-card)] p-2 text-[var(--a-ink)] md:right-5 md:top-[72px]"
            style={{ boxShadow: "var(--a-shadow-float)" }}
            initial={{ opacity: 0, scale: 0.82, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -6 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
          >
            <div className="flex items-center gap-3 px-2 pb-3 pt-2">
              <AnnieMascot size={44} state={busy ? "thinking" : "idle"} />
              <div className="min-w-0">
                <div className="text-[19px] font-black leading-none tracking-tight">Annie</div>
                <div className="mt-1 text-[13px] font-semibold text-[var(--a-mute)]">{busy ? "Working on it" : "Ask once. She handles it."}</div>
              </div>
            </div>
            <button
              type="button"
              ref={first}
              role="menuitem"
              onClick={() => {
                onClose();
                onSearch();
              }}
              className="flex min-h-[var(--a-hit)] w-full items-center gap-3 rounded-full bg-[var(--a-mod)] px-4 text-left text-[14.5px] font-bold text-[var(--a-mute)] transition-colors hover:text-[var(--a-ink)]"
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={2.1} />
              <span className="flex-1">Search or jump anywhere</span>
              <kbd className="rounded-md border border-[var(--a-line)] px-1.5 py-0.5 font-mono text-[11px] font-bold">Ctrl K</kbd>
            </button>
            <div className="mt-2 flex flex-col">
              {items.map((it, i) => (
                <button
                  key={it.id}
                  type="button"
                  role="menuitem"
                  disabled={it.disabled}
                  onClick={() => {
                    onClose();
                    it.onSelect();
                  }}
                  className={`flex min-h-[52px] items-center gap-3.5 rounded-[var(--a-r-inner)] px-3 text-left transition-colors hover:bg-[var(--a-ink)]/8 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent ${
                    it.danger ? "text-[var(--a-err)]" : ""
                  } ${i > 0 ? "border-t border-[var(--a-line)]" : ""}`}
                >
                  <it.Icon className="h-[22px] w-[22px] shrink-0" strokeWidth={2.1} />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-extrabold leading-tight">{it.label}</span>
                    {it.hint && <span className="block text-[12.5px] font-semibold text-[var(--a-mute)]">{it.hint}</span>}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
