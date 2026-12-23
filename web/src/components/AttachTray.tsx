import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, FileText, Image as ImageIcon, Paperclip, X } from "lucide-react";

/**
 * Photos and files for a message. Up to four, each with a preview and a way to take it back out. Drop them
 * on the box, paste a screenshot, or use the tray: Photo, Camera (on phones) and File. The limit is the
 * server's, 5 MB a file. Bigger photos are fine: they are made smaller before they go.
 */
export const MAX_FILES = 4;
const LIMITS = { image: 30 * 1024 * 1024, pdf: 5 * 1024 * 1024, text: 5 * 1024 * 1024 };
const TEXTY = /\.(txt|md|csv|json|log)$/i;

export interface Pick {
  id: string;
  file: File;
  url?: string;
}

const kindOf = (f: File): "image" | "pdf" | "text" | null =>
  f.type.startsWith("image/") ? "image" : f.type === "application/pdf" || /\.(pdf|docx)$/i.test(f.name) ? "pdf" : TEXTY.test(f.name) ? "text" : null;

const size = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Checks what was offered and says, in plain words, what was left out. */
export function accept(offered: File[], have: number): { ok: Pick[]; note: string | null } {
  const ok: Pick[] = [];
  const notes: string[] = [];
  for (const f of offered) {
    const k = kindOf(f);
    if (!k) notes.push(`${f.name} isn’t a photo, PDF, Word or text file.`);
    else if (f.size > LIMITS[k]) notes.push(`${f.name} is ${size(f.size)}. The limit is ${size(LIMITS[k])}.`);
    else if (have + ok.length >= MAX_FILES) notes.push(`Four at a time. ${f.name} was left out.`);
    else ok.push({ id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 6)}`, file: f, url: k === "image" ? URL.createObjectURL(f) : undefined });
  }
  return { ok, note: notes.length ? notes.join(" ") : null };
}

export function Chips({ picks, onRemove, note }: { picks: Pick[]; onRemove: (id: string) => void; note: string | null }) {
  return (
    <div aria-live="polite">
      <AnimatePresence initial={false}>
        {picks.length > 0 && (
          <motion.ul
            key="chips"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="pointer-events-auto mb-2 flex gap-2 overflow-x-auto pl-12"
            aria-label={`${picks.length} of ${MAX_FILES} files attached`}
          >
            {picks.map((p) => (
              <motion.li
                key={p.id}
                layout
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                className="relative flex h-16 shrink-0 items-center gap-2 overflow-hidden rounded-[var(--a-r-inner,10px)] bg-[var(--a-card,#1A1C20)] pr-9 ring-1 ring-[var(--a-line,#33383F)]"
              >
                {p.url ? (
                  <img src={p.url} alt="" className="h-16 w-16 object-cover" />
                ) : (
                  <span className="grid h-16 w-12 place-items-center text-[var(--a-mute,#A8B0B8)]"><FileText className="h-6 w-6" /></span>
                )}
                <span className={`max-w-[120px] ${p.url ? "" : "pl-0"} min-w-0 leading-tight`}>
                  <span className="block truncate text-[13px] font-extrabold">{p.file.name}</span>
                  <span className="block text-[11.5px] font-semibold text-[var(--a-mute,#A8B0B8)]">{size(p.file.size)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(p.id)}
                  aria-label={`Remove ${p.file.name}`}
                  className="absolute right-0 top-0 grid h-11 w-9 place-items-center text-[var(--a-mute,#A8B0B8)] hover:text-[var(--a-ink,#F4F6F8)]"
                >
                  <X className="h-4 w-4" strokeWidth={2.4} />
                </button>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
      {note && <p role="status" className="pointer-events-auto mb-2 pl-12 text-[12.5px] font-bold text-[var(--a-wait,#FDD663)]">{note}</p>}
    </div>
  );
}

/** The paperclip and the little tray it opens. */
export function AttachButton({ disabled, onFiles, count }: { disabled?: boolean; onFiles: (f: File[]) => void; count: number }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement | null>(null);
  const photo = useRef<HTMLInputElement | null>(null);
  const cam = useRef<HTMLInputElement | null>(null);
  const file = useRef<HTMLInputElement | null>(null);
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", out);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", out);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const input = (ref: React.RefObject<HTMLInputElement | null>, accept: string, capture?: "environment") => (
    <input
      ref={ref}
      type="file"
      hidden
      multiple={!capture}
      accept={accept}
      capture={capture}
      onChange={(e) => {
        const list = Array.from(e.target.files ?? []);
        e.target.value = "";
        setOpen(false);
        if (list.length) onFiles(list);
      }}
    />
  );
  const item = "flex min-h-[48px] items-center gap-3 rounded-full px-4 text-left text-[14.5px] font-extrabold hover:bg-[var(--a-ink,#F4F6F8)]/10";

  return (
    <div ref={wrap} className="pointer-events-auto relative">
      {input(photo, "image/*")}
      {input(cam, "image/*", "environment")}
      {input(file, ".pdf,.docx,.txt,.md,.csv,.json,.log")}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={disabled}
        aria-label="Attach a photo or file"
        aria-expanded={open}
        aria-haspopup="menu"
        className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full border text-[var(--a-ink)] shadow-xl transition-[transform,background-color] duration-150 hover:scale-105 active:scale-95 disabled:opacity-50 ${
          open ? "border-[var(--a-ink)] bg-[var(--a-inv)] text-[var(--a-on)]" : "border-[var(--a-mute)]/30 bg-[var(--a-card)]"
        }`}
      >
        <Paperclip className={`h-[17px] w-[17px] transition-transform sm:h-[19px] sm:w-[19px] ${open ? "-rotate-[38deg]" : ""}`} />
        {count > 0 && <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[var(--a-ok)] px-1 text-[11px] font-black text-[var(--a-on)]">{count}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, scale: 0.7, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 4 }}
            transition={{ type: "spring", stiffness: 460, damping: 30 }}
            className="absolute bottom-[52px] left-0 z-30 grid w-[168px] origin-bottom-left gap-0.5 rounded-[var(--a-r-card,18px)] bg-[var(--a-card,#1A1C20)] p-1.5 text-[var(--a-ink,#F4F6F8)] shadow-2xl ring-1 ring-[var(--a-line,#33383F)]"
          >
            <button type="button" role="menuitem" className={item} onClick={() => photo.current?.click()}><ImageIcon className="h-[22px] w-[22px]" strokeWidth={2.1} />Photo</button>
            {touch && <button type="button" role="menuitem" className={item} onClick={() => cam.current?.click()}><Camera className="h-[22px] w-[22px]" strokeWidth={2.1} />Camera</button>}
            <button type="button" role="menuitem" className={item} onClick={() => file.current?.click()}><FileText className="h-[22px] w-[22px]" strokeWidth={2.1} />File</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
