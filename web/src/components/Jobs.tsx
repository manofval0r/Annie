import { useState, type ReactNode } from "react";

/** One thing Annie is running, the size of a notification: what it is, the fact that matters, tap for its buttons. */
export function Job({ icon, title, sub, fact, children, open: startOpen = false }: { icon: ReactNode; title: string; sub: ReactNode; fact?: ReactNode; children?: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <article className="rounded-[18px] bg-[var(--a-card)] p-[10px]">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[48px] w-full items-center gap-3 px-1 text-left">
        <span className="shrink-0 text-[var(--a-mute)] [&>svg]:size-6">{icon}</span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[15px] font-extrabold text-[var(--a-ink)]">{title}</b>
          <span className="block text-[13px] text-[var(--a-mute)]">{sub}</span>
        </span>
        {fact && <span className="shrink-0 text-right text-[15px] font-black text-[var(--a-ink)]">{fact}</span>}
      </button>
      {open && children && <div className="mt-[10px] flex flex-wrap gap-2">{children}</div>}
    </article>
  );
}

/** A button inside a job: the card's corner less its padding. */
export const act = "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] bg-[var(--a-bg)] px-3 text-[13px] font-extrabold text-[var(--a-ink)] disabled:opacity-50";
export const actMain = "inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[10px] bg-[var(--a-ink)] px-3 text-[13px] font-extrabold text-[var(--a-bg)] disabled:opacity-50";

export function Group({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section aria-label={name} className="space-y-2">
      <h3 className="px-1 text-[13px] font-extrabold text-[var(--a-mute)]">{name}</h3>
      {children}
    </section>
  );
}
