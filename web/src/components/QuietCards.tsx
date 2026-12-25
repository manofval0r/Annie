import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { emailHeading, safeHref } from "./cardWords";

// Search results and emails read as part of the answer: no box, no picture, no title of their own.

const link = "min-h-[44px] rounded-md text-left text-[14px] font-bold text-[var(--a-mute)] hover:text-[var(--a-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--a-ink)] disabled:opacity-40";
const lines = "divide-y divide-[var(--a-line)]";

interface Result { title: string; url: string; domain: string }

/** Where the answer came from: three sites, "+2", and the whole list on a tap. */
export function Sources({ results, busy, onSend }: { results: Result[]; busy: boolean; onSend: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const sites = [...new Set(results.map((r) => r.domain.replace(/^www\./, "")).filter(Boolean))];
  if (sites.length === 0) return null;
  return (
    <div className="mt-1 text-[var(--a-ink)]">
      <button type="button" aria-expanded={open} aria-label={`Sources: ${sites.join(", ")}`} onClick={() => setOpen(!open)} className="flex min-h-[44px] max-w-full items-center gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--a-ink)]">
        {sites.slice(0, 3).map((s) => (
          <span key={s} className="flex min-w-0 items-center gap-1.5 rounded-full bg-[var(--a-card)] px-2.5 py-1 text-[13px] font-semibold text-[var(--a-mute)]">
            <b aria-hidden="true" className="font-black uppercase text-[var(--a-ink)]">{s[0]}</b>
            <span className="truncate">{s}</span>
          </span>
        ))}
        {sites.length > 3 && <span className="shrink-0 px-1 text-[13px] font-extrabold text-[var(--a-mute)]">+{sites.length - 3}</span>}
      </button>
      {open && (
        <ul className={lines}>
          {results.map((r) => {
            const href = safeHref(r.url);
            return (
              <li key={r.url} className="flex items-center gap-4">
                <a href={href ?? undefined} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 py-2.5 hover:underline">
                  <span className="flex items-center gap-1.5 text-[14.5px] font-bold"><span className="truncate">{r.title}</span>{href && <ExternalLink className="h-3 w-3 shrink-0 text-[var(--a-mute)]" />}</span>
                  <span className="block truncate text-[13px] font-semibold text-[var(--a-mute)]">{r.domain}</span>
                </a>
                {href && <button type="button" disabled={busy} onClick={() => onSend(`Browse ${href}`)} className={`${link} shrink-0`}>Read for me</button>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface Email { id: string; subject: string; from: string; date: string }

export function EmailList({ label, count, items, busy, onSend }: { label?: string; count: number; items: Email[]; busy: boolean; onSend: (text: string) => void }) {
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;                      // the answer has already said so
  return (
    <div className="mt-3 text-[var(--a-ink)]">
      <h3 className="text-[14px] font-extrabold text-[var(--a-mute)]">{emailHeading(label, count)}</h3>
      <ul className={lines}>
        {(all ? items : items.slice(0, 3)).map((m) => (
          <li key={m.id}>
            <button type="button" disabled={busy} onClick={() => onSend(`Open email: ${m.subject}`)} className="block w-full rounded-md py-2 text-left hover:bg-[var(--a-card)] focus-visible:outline-2 focus-visible:outline-[var(--a-ink)] disabled:opacity-60">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[14.5px] font-extrabold">{m.from}</span>
                {m.date && <span className="shrink-0 text-[12.5px] font-semibold text-[var(--a-mute)]">{m.date}</span>}
              </span>
              <span className="block truncate text-[14px] font-semibold text-[var(--a-mute)]">{m.subject}</span>
            </button>
          </li>
        ))}
      </ul>
      {!all && items.length > 3 && <button type="button" onClick={() => setAll(true)} className={link}>Show all {items.length}</button>}
    </div>
  );
}

export function OpenEmail({ subject, from, date, excerpt, links = [], searchPrompt, busy, onSend, onDraft }: {
  subject: string; from: string; date: string; excerpt: string; links?: string[]; searchPrompt?: string; busy: boolean; onSend: (text: string) => void; onDraft: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const sites = links.map(safeHref).filter((u): u is string => u !== null && u.startsWith("http")).slice(0, 2);
  return (
    <div className="mt-3 text-[var(--a-ink)]">
      <h3 className="text-[15.5px] font-extrabold leading-snug [overflow-wrap:anywhere]">{subject}</h3>
      <p className="text-[13px] font-semibold text-[var(--a-mute)]">{[from, date].filter(Boolean).join(" · ")}</p>
      {excerpt && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-1.5 block w-full rounded-md text-left focus-visible:outline-2 focus-visible:outline-[var(--a-ink)]">
          <span className={`whitespace-pre-wrap text-[14.5px] leading-relaxed [overflow-wrap:anywhere] ${open ? "block" : "line-clamp-3"}`}>{excerpt}</span>
          <span className="mt-0.5 flex min-h-[32px] items-center gap-1 text-[14px] font-bold text-[var(--a-mute)]">{open ? "Less" : "Read the email"}<ChevronDown className={`h-3.5 w-3.5 ${open ? "rotate-180" : ""}`} /></span>
        </button>
      )}
      <div className="flex flex-wrap gap-x-5">
        <button type="button" disabled={busy} onClick={() => onDraft(`Draft a reply to ${from} about "${subject}" saying `)} className={link}>Reply</button>
        {sites.map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer" className={`${link} inline-flex items-center gap-1.5`}>{new URL(u).hostname.replace(/^www\./, "")}<ExternalLink className="h-3 w-3" /></a>)}
        {searchPrompt && <button type="button" disabled={busy} onClick={() => onSend(searchPrompt)} className={link}>Search the web</button>}
      </div>
    </div>
  );
}
