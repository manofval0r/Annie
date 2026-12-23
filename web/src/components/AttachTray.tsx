import { CameraView } from "./CameraView";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, FileText, Image as ImageIcon, Paperclip, X } from "lucide-react";

/**
 * Photos and files for a message. Up to four, each with a preview and a way to take it back out. Drop them
 * on the box, paste a screenshot, or use the drawer: Camera, Photos and Files. The limit is the
 * server's, 5 MB a file; photos are made smaller before they go.
 */
export const MAX_FILES = 4;
// A photo is made smaller before it goes, so its own size only matters when it is absurd.
const LIMITS = { image: 40 * 1024 * 1024, pdf: 5 * 1024 * 1024, text: 5 * 1024 * 1024 };
const TEXTY = /\.(txt|eml|json|ics)$/i;

export interface Pick {
  id: string;
  file: File;
  url?: string;
}

const kindOf = (f: File): "image" | "pdf" | "text" | null =>
  f.type.startsWith("image/") ? "image" : f.type === "application/pdf" || /\.(pdf|docx)$/i.test(f.name) ? "pdf" : TEXTY.test(f.name) || f.type.startsWith("text/") ? "text" : null;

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

/** The paperclip, and the drawer it opens: take a picture right there, or choose photos or files. */
export function AttachButton({ disabled, onFiles, count }: { disabled?: boolean; onFiles: (f: File[]) => void; count: number }) {
  const [open, setOpen] = useState(false);
  const [shooting, setShooting] = useState(false);
  const [note, setNote] = useState("");
  const wrap = useRef<HTMLDivElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const photo = useRef<HTMLInputElement | null>(null);
  const file = useRef<HTMLInputElement | null>(null);
  const camera = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
  const close = () => { setOpen(false); setShooting(false); setNote(""); };

  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { close(); button.current?.focus(); } };
    window.addEventListener("pointerdown", out);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", out);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const input = (ref: React.RefObject<HTMLInputElement | null>, accept: string) => (
    <input
      ref={ref}
      type="file"
      hidden
      multiple
      accept={accept}
      onChange={(e) => {
        const list = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (list.length) { close(); onFiles(list); }
      }}
    />
  );
  const tile = "flex min-h-[104px] flex-1 flex-col justify-between rounded-[var(--a-r-card)] p-3.5 text-left text-[15.5px] font-extrabold text-white transition-transform hover:-translate-y-0.5 active:scale-95";

  return (
    <div ref={wrap} className="pointer-events-auto relative">
      {input(photo, "image/*")}
      {input(file, ".pdf,.docx,.txt,.eml,.json,.ics")}
      <button
        ref={button}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        disabled={disabled}
        aria-label="Attach a photo or file"
        aria-expanded={open}
        aria-haspopup="dialog"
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
            role="dialog"
            aria-label="Add to your message"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className="z-40 bg-[var(--a-bar)] p-3.5 text-[var(--a-ink)] shadow-2xl ring-1 ring-[var(--a-line)] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:rounded-t-[26px] max-sm:pb-[calc(18px+env(safe-area-inset-bottom))] sm:absolute sm:bottom-[54px] sm:left-0 sm:w-[380px] sm:rounded-[22px]"
          >
            {shooting ? (
              <CameraView onBack={() => setShooting(false)} onShot={(f) => { close(); onFiles([f]); }} onRefused={(why) => { setShooting(false); setNote(why); }} />
            ) : (
              <>
                <h2 className="px-1 pb-3 text-[20px] font-black tracking-[-0.02em]">Add to your message</h2>
                <div className="flex gap-2">
                  {camera && <button type="button" autoFocus className={`${tile} bg-[#2F6BD6]`} onClick={() => { setNote(""); setShooting(true); }}><Camera className="h-8 w-8" strokeWidth={2} />Camera</button>}
                  <button type="button" className={`${tile} bg-[#7B4FC9]`} onClick={() => photo.current?.click()}><ImageIcon className="h-8 w-8" strokeWidth={2} />Photos</button>
                  <button type="button" className={`${tile} bg-[#1F7A5C]`} onClick={() => file.current?.click()}><FileText className="h-8 w-8" strokeWidth={2} />Files</button>
                </div>
                {note && <p role="alert" className="px-1 pt-3 text-[13.5px] font-bold">{note}</p>}
                <p className="px-1 pt-3 text-[13px] font-semibold text-[var(--a-mute)]">Up to four at a time: photos, PDF, Word or text, 5 MB each.</p>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
