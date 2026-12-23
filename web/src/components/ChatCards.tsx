import { eventDay } from "../lib/eventDay";
import { BookingCard } from "./BookingCard";
import { CardTop } from "./CardTop";
import { SecureLoginCard } from "./SecureLogin";
import { lazy, Suspense, useState } from "react";

const LivingWeather = lazy(() => import("./LivingWeather"));
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftRight, Bot, Calendar, CalendarPlus, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CloudSun, ExternalLink, Eye, Globe, KeyRound, ListChecks, Mail, MapPin, Newspaper, PlugZap, Search, ShieldAlert, Ticket, Utensils } from "lucide-react";

export type UiCard =
  | {
      type: "connect";
      provider: string;
      title: string;
      description: string;
      ctaLabel: string;
      actionUrl: string;
    }
  | {
      type: "calendar";
      rangeLabel: string;
      connected: boolean;
      events: Array<{
        id: string;
        title: string;
        start: string;
        timeLabel: string;
        location?: string | null;
        source: "google" | "annie";
      }>;
    }
  | {
      type: "emails";
      label?: string;
      unreadCount: number;
      items: Array<{
        id: string;
        subject: string;
        from: string;
        snippet: string;
        date: string;
      }>;
    }
  | {
      type: "briefing";
      weather: { tempC: number; rainProbability: number; summary: string } | null;
      events: Array<{ id: string; title: string; timeLabel: string; location?: string | null }>;
      unreadCount: number | null;
      holiday: { name: string; date: string } | null;
      pendingApprovalsCount?: number;
      monthlySpendUsd?: number | null;
      mutedSections?: string[];
    }
  | {
      type: "news_prefs";
      options: Array<{ label: string; prompt: string }>;
    }
  | {
      type: "browser";
      url: string;
      domain: string;
      title: string;
      summary: string;
      mode: "headless-chromium" | "fetch-fallback";
      latencyMs: number;
      screenshotDataUrl?: string;
      links?: Array<{ text: string; href: string }>;
      suspicions?: string[];
      requiresAuth?: boolean;
      usedSavedSession?: boolean;
      handoffReason?: string;
      /** `url` opens Annie's own browser for the person, not the website. */
      takeover?: boolean;
      stepsCount?: number;
    }
  | {
      type: "a2a";
      bookingId: string;
      approvalId?: string;
      venueType: "restaurant" | "cinema" | "external";
      agentName: string;
      agentUrl: string;
      venueName: string;
      slotLabel: string;
      seatsOrParty: string;
      slots?: string[];
      seatGrid?: Array<{ id: string; row: string; col: number; status: "available" | "held" | "taken" }>;
      conflictNote?: string;
      /** A demo agent answered. Nothing was held or booked. */
      simulated?: boolean;
      transcript: Array<{ from: string; to: string; step: string; text: string }>;
    }
  | {
      type: "watcher";
      id: string;
      url: string;
      domain: string;
      label: string;
      lastHash: string;
      status: string;
      was?: string;
      now?: string;
      lastCheckedAt?: string;
    }
  | {
      type: "weather";
      place: string;
      tempC: number;
      rainProbability?: number;
      summary?: string;
      uvIndex?: number;
      airNote?: string;
    }
  | {
      type: "web_booking";
      cinemaName: string;
      siteUrl: string;
      state: "running" | "asks" | "paying" | "booked" | "stopped";
      steps: Array<{ text: string; done: boolean }>;
      message: string;
      amount?: string;
      confirmation?: string;
      payUrl?: string;
    }
  | {
      type: "plan";
      horizonLabel: string;
      totalEvents: number;
      connected: boolean;
      monthIso?: string;
      events?: Array<{ id: string; title: string; start: string; timeLabel: string; location?: string | null }>;
      sections: Array<{ title: string; items: string[] }>;
      suggestedPrompts?: string[];
    }
  | {
      type: "currency";
      amount: number;
      from: string;
      to: string;
      converted: number;
      rate: number;
      date: string;
      source: string;
    }
  | {
      type: "search";
      query: string;
      source: string;
      results: Array<{ title: string; url: string; domain: string; snippet: string }>;
    }
  | {
      type: "email_detail";
      subject: string;
      from: string;
      date: string;
      excerpt: string;
      links?: string[];
      searchPrompt?: string;
    }
  | {
      type: "email_draft";
      approvalId: string;
      to: string;
      subject: string;
      body: string;
    }
  | { type: "reminder"; reminderId: string; title: string; at: string; when: string }
  | { type: "secure_login"; site: string; then: string }
  | { type: "todo"; list: string; items: string[]; where?: string }
  | { type: "file"; name: string; format: "pdf" | "docx" | "pptx"; url: string }
  | {
      type: "subscriptions";
      monthlyBurn: Record<string, number>;
      items: Array<{
        id: string;
        vendor: string;
        amount: number;
        currency: string;
        cadence: string;
        nextRenewalAt: string | null;
      }>;
    }
  | {
      type: "automation";
      id: string;
      kind: string;
      title: string;
      status: string;
      nextRunAt?: string | null;
      mapsUrl?: string;
      webhookPath?: string;
    };

/** A list to tick off. Each tick is an ordinary message, so it works the same wherever the list is kept. */
function TodoCard({ card, busy, onSend }: { card: Extract<UiCard, { type: "todo" }>; busy?: boolean; onSend: (text: string) => void }) {
  const [done, setDone] = useState<string[]>([]);
  return (
    <div className="w-full overflow-hidden rounded-[18px] bg-[#1b1d22] text-[#f4f6f8]">
      <CardTop scene="file" title={`${card.list[0].toUpperCase()}${card.list.slice(1)} list`} meta={`${card.items.length} left${card.where ? ` · ${card.where}` : ""}`} />
      <ul className="p-2">
        {card.items.map((item) => {
          const ticked = done.includes(item);
          return (
            <li key={item}>
              <button
                type="button"
                disabled={busy || ticked}
                aria-label={`Tick off ${item}`}
                onClick={() => {
                  setDone((d) => [...d, item]);
                  onSend(`Tick off "${item.replace(/"/g, "")}" from my ${card.list} list`);
                }}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-full px-3 text-left text-[15px] font-bold hover:bg-white/5"
              >
                <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-white/40 text-[13px] ${ticked ? "bg-[#f4f6f8] text-[#14161b]" : ""}`}>{ticked ? "✓" : ""}</span>
                <span className={`min-w-0 break-words ${ticked ? "line-through opacity-50" : ""}`}>{item}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface ChatCardProps {
  card: UiCard;
  busy?: boolean;
  onAskDraft: (draft: string) => void;
  onSendPrompt: (prompt: string) => void;
}

/** "2 minutes ago", "just now". */
function ago(iso: string): string {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(m) || m < 1) return "just now";
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} hour${h === 1 ? "" : "s"} ago` : new Date(iso).toLocaleDateString();
}

function safeHref(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/auth/") || trimmed.startsWith("/api/")) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:") {
      return u.toString();
    }
  } catch {
    // reject malformed or unsafe URLs
  }
  return null;
}

function MonthlyCalendarWidget({
  monthIso,
  events,
  onAskDraft,
}: {
  monthIso?: string;
  events: Array<{ id: string; title: string; start: string; timeLabel: string; location?: string | null }>;
  onAskDraft: (draft: string) => void;
}) {
  const baseDate = monthIso ? new Date(monthIso) : new Date();
  const [viewYear, setViewYear] = useState(baseDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(baseDate.getMonth());
  const [selectedDay, setSelectedDay] = useState<number | null>(baseDate.getDate());

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const monthName = new Date(viewYear, viewMonth, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
  const today = new Date();

  const eventsByDay = new Map<number, typeof events>();
  for (const ev of events) {
    const d = new Date(ev.start);
    if (Number.isFinite(d.getTime()) && d.getFullYear() === viewYear && d.getMonth() === viewMonth) {
      const day = d.getDate();
      const arr = eventsByDay.get(day) ?? [];
      arr.push(ev);
      eventsByDay.set(day, arr);
    }
  }

  const selectedEvents = selectedDay ? (eventsByDay.get(selectedDay) ?? []) : [];
  const selectedLabel = selectedDay
    ? new Date(viewYear, viewMonth, selectedDay).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : "";

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setSelectedDay(null);
  };

  return (
    <div className="rounded-lg border border-[var(--a-mute)]/15 bg-[var(--a-bg)] p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12.5px] font-extrabold text-[var(--a-ink)]">{monthName}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="grid h-7 w-7 place-items-center rounded-md border border-[var(--a-mute)]/20 text-[var(--a-ink)] hover:border-[var(--a-ink)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="grid h-7 w-7 place-items-center rounded-md border border-[var(--a-mute)]/20 text-[var(--a-ink)] hover:border-[var(--a-ink)]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-bold text-[var(--a-mute)]">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
          <div key={d} className="py-0.5">{d}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
          <div key={`blank-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const day = idx + 1;
          const hasEvents = eventsByDay.has(day);
          const isToday =
            today.getFullYear() === viewYear && today.getMonth() === viewMonth && today.getDate() === day;
          const isSelected = selectedDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`relative flex h-8 flex-col items-center justify-center rounded-md text-[12px] font-bold transition ${
                isSelected
                  ? "bg-[var(--a-inv)] text-[var(--a-on)]"
                  : isToday
                  ? "border border-[var(--a-ink)]/60 bg-[var(--a-card)] text-[var(--a-ink)]"
                  : "text-[var(--a-ink)] hover:bg-[var(--a-card)]"
              }`}
            >
              <span>{day}</span>
              {hasEvents && (
                <span
                  className={`mt-0.5 h-1 w-1 rounded-full ${isSelected ? "bg-[var(--a-bg)]" : "bg-[var(--a-ok)]"}`}
                />
              )}
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--a-mute)]/15 pt-2 text-[12px]">
          <div className="min-w-0 flex-1 text-[var(--a-ink)]">
            {selectedEvents.length > 0 ? (
              <span className="font-semibold">
                {selectedLabel}: {selectedEvents.map((e) => e.title).join(", ")}
              </span>
            ) : (
              <span className="text-[var(--a-mute)]">{selectedLabel} is open</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onAskDraft(`Schedule an event on ${selectedLabel}: `)}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--a-mute)]/25 px-2 py-1 text-[11px] font-bold text-[var(--a-ink)] hover:border-[var(--a-ink)]"
          >
            <CalendarPlus className="h-3 w-3" />
            Add
          </button>
        </div>
      )}
    </div>
  );
}

export function ChatInlineCard({ card, busy = false, onAskDraft, onSendPrompt }: ChatCardProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAuthForm, setShowAuthForm] = useState(false);
  const [cookieDraft, setCookieDraft] = useState("");
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [approvalChoice, setApprovalChoice] = useState<"pending" | "approved" | "declined">("pending");
  const [ambientOpen, setAmbientOpen] = useState(false);
  const [digestFeedbackNote, setDigestFeedbackNote] = useState<string | null>(null);
  const [hiddenSections, setHiddenSections] = useState<string[]>(() =>
    card.type === "briefing" && card.mutedSections ? card.mutedSections : []
  );

  const sendDigestFeedback = async (section: string, action: "mute" | "unmute" | "snooze_2h" | "snooze_tomorrow") => {
    const res = await fetch("/api/digest/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section, action }),
    }).catch(() => null);
    if (res?.ok) {
      if (action === "unmute") {
        setHiddenSections((prev) => prev.filter((s) => s !== section));
        setDigestFeedbackNote(`Restored ${section} in future briefs.`);
      } else {
        setHiddenSections((prev) => (prev.includes(section) ? prev : [...prev, section]));
        setDigestFeedbackNote(
          action === "mute" ? `Muted ${section} from future briefs.` : `Snoozed ${section} (${action === "snooze_2h" ? "2h" : "24h"}).`
        );
      }
    }
  };

  if (card.type === "connect") {
    const href = safeHref(card.actionUrl);
    return (
      <div className="mt-3 rounded-xl border border-[var(--a-ink)]/25 bg-[var(--a-bg)] p-4">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--a-inv)] text-[var(--a-on)]">
            <PlugZap className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-extrabold text-[var(--a-ink)]">{card.title}</div>
            <p className="mt-1 text-[13px] leading-snug text-[var(--a-mute)]">{card.description}</p>
            {href && (
              <a
                href={href}
                className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[var(--a-inv)] px-5 text-[13px] font-bold text-[var(--a-on)] transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--a-ink)]"
              >
                {card.ctaLabel}
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (card.type === "calendar") {
    // As the mockup: the week as a strip with a dot where something is on, then each day with its things.
    const day = (d: Date) => d.toDateString();
    const dated = card.events.map((ev) => ({ ...ev, d: eventDay(ev.start) })).filter((ev) => !Number.isNaN(ev.d.getTime()));
    const first = dated[0]?.d ?? new Date();
    const monday = new Date(first); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const week = Array.from({ length: 7 }, (_, k) => { const d = new Date(monday); d.setDate(monday.getDate() + k); return d; });
    const today = day(new Date());
    const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(undefined, o);
    const range = `${week[0].getDate()} to ${fmt(week[6], { day: "numeric", month: "long" })}`;
    const days = [...new Set(dated.map((ev) => day(ev.d)))].map((k) => ({ d: new Date(k), items: dated.filter((ev) => day(ev.d) === k) }));
    const hue = (source: string) => (source === "google" ? "#5E9CF0" : "#A78BFA");
    return (
      <div className="relative mt-12 rounded-[18px] bg-[var(--a-card)] pb-3">
        <CardTop scene="day" title={card.rangeLabel} meta={range} />
        <div className="mx-4 mt-2 grid grid-cols-7 gap-1 rounded-[12px] bg-[var(--a-ink)]/[0.06] p-1.5">
          {week.map((d) => {
            const on = day(d) === today;
            const count = dated.filter((ev) => day(ev.d) === day(d));
            return (
              <div key={d.toISOString()} className={`flex flex-col items-center rounded-[8px] py-1.5 ${on ? "bg-[#F4F6F8] text-[#14161B]" : ""}`}>
                <span className={`text-[11px] font-bold ${on ? "" : "text-[var(--a-mute)]"}`}>{fmt(d, { weekday: "narrow" })}</span>
                <span className="text-[18px] font-extrabold leading-tight">{d.getDate()}</span>
                <span className="mt-0.5 flex h-[5px] gap-[2px]">{count.slice(0, 3).map((ev) => <i key={ev.id} className="h-[5px] w-[5px] rounded-[1px]" style={{ background: hue(ev.source) }} />)}</span>
              </div>
            );
          })}
        </div>
        {days.length === 0 ? (
          <div className="px-5 py-3 text-[14px] font-semibold text-[var(--a-mute)]">Nothing on {card.rangeLabel.toLowerCase()}.</div>
        ) : (
          <div className="annie-scroll mx-4 mt-2 max-h-[320px] overflow-y-auto">
            {days.map(({ d, items }) => (
              <div key={d.toISOString()} className="flex gap-3 border-t border-[var(--a-line)] py-3 first:border-t-0">
                <div className="flex w-[52px] shrink-0 flex-col items-center">
                  <span className="text-[13px] font-extrabold">{fmt(d, { weekday: "short" })}</span>
                  <span className="mt-0.5 w-full rounded-[8px] bg-[#F4F6F8] text-center text-[22px] font-black leading-[36px] text-[#14161B]">{d.getDate()}</span>
                  {day(d) === today && <span className="mt-1 text-[12px] font-extrabold">Today</span>}
                </div>
                <div className="min-w-0 flex-1 space-y-2.5">
                  {items.map((ev) => (
                    <div key={ev.id} className="flex gap-3">
                      <span className="w-[66px] shrink-0 whitespace-nowrap text-right text-[14px] font-extrabold">{ev.timeLabel}</span>
                      <span className="min-w-0">
                        <b className="block text-[15px] font-extrabold leading-tight">{ev.title}</b>
                        <span className="text-[13px] font-semibold text-[var(--a-mute)]">
                          <span className="font-extrabold" style={{ color: hue(ev.source) }}>{ev.source === "google" ? "Calendar" : "Reminder"}</span>
                          {ev.location ? `, ${ev.location}` : ""}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        <button type="button" onClick={() => onAskDraft("Add to my Google Calendar: ")} className="mx-4 mt-2 min-h-[44px] rounded-full border border-[var(--a-edge)] px-4 text-[14px] font-extrabold">Add event</button>
      </div>
    );
  }

  if (card.type === "emails") {
    return (
      <div className="relative mt-12 rounded-[18px] bg-[var(--a-card)]">
        <CardTop scene="mail" title={card.label ? `Gmail · ${card.label}` : "Unread inbox"} figure={`${card.unreadCount} email${card.unreadCount === 1 ? "" : "s"}`} />
        {card.items.length === 0 ? (
          <div className="px-4 py-3 text-[13px] text-[var(--a-mute)]">Zero unread messages.</div>
        ) : (
          <div className="annie-scroll max-h-[300px] divide-y divide-[var(--a-mute)]/10 overflow-y-auto">
            {card.items.map((item) => {
              const open = expandedId === item.id;
              return (
                <div
                  key={item.id}
                  className="px-4 py-3 text-left transition hover:bg-[var(--a-card)]/60"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : item.id)}
                    className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--a-ink)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13.5px] font-bold text-[var(--a-ink)]">{item.subject}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 text-[var(--a-mute)] transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                      />
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[12px] text-[var(--a-mute)]">
                      <span className="truncate">{item.from}</span>
                      {item.date && <span className="shrink-0">{item.date}</span>}
                    </div>
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.05, 0.7, 0.1, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="mt-2 border-t border-[var(--a-mute)]/15 pt-2 text-[12.5px] leading-relaxed text-[var(--a-ink)]">
                          {item.snippet || "No preview text."}
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onSendPrompt(`Read the full email about ${item.subject}`)}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--a-mute)]/25 bg-[var(--a-bar)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] disabled:opacity-40"
                          >
                            <Mail className="h-3 w-3" />
                            Read full email
                          </button>
                          <button
                            type="button"
                            onClick={() => onAskDraft(`Draft a reply to ${item.from} about "${item.subject}" saying `)}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--a-mute)]/20 bg-transparent px-2.5 py-1 text-[11.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)]"
                          >
                            Reply
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onSendPrompt(`Star the email about ${item.subject}`)}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--a-mute)]/20 bg-transparent px-2.5 py-1 text-[11.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)] disabled:opacity-40"
                          >
                            Star
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onSendPrompt(`Search the web for ${item.subject} ${item.from}`)}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--a-mute)]/20 bg-transparent px-2.5 py-1 text-[11.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)] disabled:opacity-40"
                          >
                            <Search className="h-3 w-3" />
                            Search web
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (card.type === "news_prefs") {
    return (
      <div className="mt-3 rounded-xl border border-[var(--a-mute)]/20 bg-[var(--a-bar)] p-4">
        <div className="mb-2.5 flex items-center gap-2 text-[13px] font-extrabold text-[var(--a-ink)]">
          <Newspaper className="h-4 w-4 text-[var(--a-ink)]" />
          <span>Choose your news beat</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {card.options.map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => onSendPrompt(opt.prompt)}
              className="min-h-[42px] rounded-xl border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-3 py-2 text-[12.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--a-ink)]"
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (card.type === "browser") {
    const browserHref = safeHref(card.url);
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[var(--a-mute)]/25 bg-[var(--a-bar)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--a-mute)]/15 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-[var(--a-ink)]" />
            {browserHref ? (
              <a
                href={browserHref}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-[13px] font-bold text-[var(--a-ink)] hover:underline"
              >
                {card.title || card.domain}
              </a>
            ) : (
              <span className="truncate text-[13px] font-bold text-[var(--a-ink)]">{card.title || card.domain}</span>
            )}
          </div>
          <span className="shrink-0 rounded-md border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--a-ink)]">
            {card.mode === "headless-chromium" ? "Headless Chromium" : "Safe Fetch"} · {card.latencyMs}ms
          </span>
        </div>
        {card.screenshotDataUrl && (
          <div className="border-b border-[var(--a-mute)]/15 bg-[var(--a-bg)]">
            <img
              src={card.screenshotDataUrl}
              alt={`Live browser capture of ${card.domain}`}
              className="max-h-56 w-full object-cover object-top"
            />
          </div>
        )}
        <div className="space-y-2 p-3.5">
          {card.handoffReason && browserHref && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[var(--a-ink)]/25 bg-[var(--a-card)] px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-extrabold text-[var(--a-ink)]">
                  {card.takeover
                    ? "Your turn in my browser"
                    : card.handoffReason === "payment_required"
                    ? "Paused at Checkout (Payments Blocked)"
                    : card.handoffReason === "captcha_challenge"
                      ? "Human Verification Required"
                      : "Take Over in Browser"}
                </div>
                <div className="text-[11.5px] text-[var(--a-mute)]">
                  {card.stepsCount ? `Completed ${card.stepsCount} step${card.stepsCount === 1 ? "" : "s"} · ` : ""}
                  {card.takeover ? `Do your part on ${card.domain}, then tell me you’re done.` : `Continue directly on ${card.domain} to finish safely.`}
                </div>
              </div>
              <a
                href={browserHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-[var(--a-inv)] px-3.5 py-1.5 text-[12px] font-extrabold text-[var(--a-on)] transition hover:bg-[var(--a-inv)]/85"
              >
                {card.takeover ? "Open my browser" : "Finish in Browser"}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
          {card.suspicions && card.suspicions.length > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--a-wait)]/30 bg-[var(--a-wait)]/10 px-2.5 py-1.5 text-[12px] font-semibold text-[var(--a-wait)]">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              Quarantined {card.suspicions.length} prompt-injection pattern(s) on this page.
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {card.requiresAuth && (
              <button
                type="button"
                onClick={() => setShowAuthForm((v) => !v)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--a-inv)] px-3 py-1.5 text-[12px] font-extrabold text-[var(--a-on)] transition hover:bg-[var(--a-inv)]/85"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Sign In &amp; Save Session
              </button>
            )}
            {card.usedSavedSession && (
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/browser-session/${encodeURIComponent(card.domain)}`, { method: "DELETE" });
                  setAuthStatus("Saved session removed.");
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--a-ok)]/35 bg-[var(--a-ok)]/10 px-3 py-1.5 text-[12px] font-bold text-[var(--a-ok)] transition hover:border-[var(--a-ok)]"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Session Active · Forget
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => onSendPrompt(`Watch ${card.url} for changes`)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-3 py-1.5 text-[12px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] disabled:opacity-40"
            >
              <Eye className="h-3.5 w-3.5" />
              Watch in background (5m Cron)
            </button>
          </div>

          {showAuthForm && (
            <div className="mt-2 space-y-2.5 rounded-lg border border-[var(--a-mute)]/25 bg-[var(--a-bg)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-extrabold text-[var(--a-ink)]">
                  Save Encrypted Session for {card.domain}
                </span>
                <a
                  href={`https://${card.domain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[var(--a-ink)] hover:text-[var(--a-ink)] hover:underline"
                >
                  1. Open {card.domain} to Sign In
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="text-[11.5px] leading-relaxed text-[var(--a-mute)]">
                2. Copy your session cookie header (DevTools → Network/Application → Cookies, or Cookie-Editor JSON) and paste below. Annie encrypts it with AES-256-GCM and never sends it to any LLM.
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  type="password"
                  value={cookieDraft}
                  onChange={(e) => setCookieDraft(e.target.value)}
                  placeholder="Paste cookie header (name=value; ...) or Cookie-Editor JSON"
                  className="min-w-0 flex-1 rounded-lg border border-[var(--a-mute)]/25 bg-[var(--a-bar)] px-3 py-2 text-[12px] text-[var(--a-ink)] placeholder-[var(--a-mute)]/70 outline-none focus:border-[var(--a-ink)]"
                />
                <button
                  type="button"
                  disabled={!cookieDraft.trim()}
                  onClick={async () => {
                    setAuthStatus("Encrypting & saving...");
                    try {
                      const res = await fetch("/api/browser-session", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ domain: card.domain, cookieInput: cookieDraft }),
                      });
                      const data = (await res.json()) as { ok?: boolean; cookieCount?: number; error?: string };
                      if (!res.ok || !data.ok) {
                        setAuthStatus(data.error || "Could not save session.");
                        return;
                      }
                      setCookieDraft("");
                      setShowAuthForm(false);
                      setAuthStatus(`Saved ${data.cookieCount} encrypted cookie(s). Re-opening ${card.domain}...`);
                      onSendPrompt(`Browse ${card.url}`);
                    } catch {
                      setAuthStatus("Failed to save encrypted session.");
                    }
                  }}
                  className="min-h-[36px] rounded-lg bg-[var(--a-inv)] px-3.5 text-[12px] font-extrabold text-[var(--a-on)] disabled:opacity-40"
                >
                  Save &amp; Retry
                </button>
              </div>
            </div>
          )}
          {authStatus && <div className="text-[11.5px] font-semibold text-[var(--a-ink)]">{authStatus}</div>}
        </div>
      </div>
    );
  }

  if (card.type === "weather") {
    const plain = (
      <div className="mt-3 flex items-center gap-4 rounded-xl border border-[var(--a-mute)]/25 bg-[var(--a-bar)] p-4">
        <div className="text-[44px] font-black leading-none tracking-tight text-[var(--a-ink)]">{Math.round(card.tempC)}°</div>
        <div className="min-w-0 text-[13px] text-[var(--a-mute)]">
          <div className="truncate text-[15px] font-extrabold text-[var(--a-ink)]">{card.place}</div>
          {card.summary && <div>{card.summary}</div>}
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px]">
            {card.rainProbability !== undefined && <span>{Math.round(card.rainProbability)}% chance of rain</span>}
            {card.uvIndex !== undefined && <span>UV {Math.round(card.uvIndex)}</span>}
            {card.airNote && <span>{card.airNote}</span>}
          </div>
        </div>
      </div>
    );
    return (
      <Suspense fallback={plain}>
        <LivingWeather place={card.place} tempC={card.tempC} summary={card.summary} rainProbability={card.rainProbability} uvIndex={card.uvIndex} airNote={card.airNote} />
      </Suspense>
    );
  }

  if (card.type === "web_booking") {
    return (
      <BookingCard
        cinemaName={card.cinemaName}
        siteUrl={card.siteUrl}
        state={card.state}
        steps={card.steps}
        message={card.message}
        amount={card.amount}
        confirmation={card.confirmation}
        payUrl={card.payUrl}
      />
    );
  }

  if (card.type === "a2a") {
    const VenueIcon = card.venueType === "cinema" ? Ticket : card.venueType === "restaurant" ? Utensils : Bot;
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[var(--a-mute)]/25 bg-[var(--a-bar)]">
        {card.simulated && (
          <div className="border-b border-[var(--a-wait)]/25 bg-[var(--a-wait)]/10 px-4 py-2 text-[12px] font-bold text-[var(--a-wait)]">
            Demo only. Nothing was held or booked.
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--a-mute)]/15 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--a-inv)] text-[var(--a-on)]">
              <VenueIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-extrabold text-[var(--a-ink)]">{card.venueName}</div>
              <div className="truncate text-[11.5px] text-[var(--a-mute)]">
                A2A v1.0 · {card.agentName} · {card.slotLabel} · {card.seatsOrParty}
              </div>
            </div>
          </div>
          {card.approvalId && (
            <div className="flex items-center gap-1.5">
              {approvalChoice === "approved" ? (
                <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--a-ok)]/35 bg-[var(--a-ok)]/15 px-3 text-[12px] font-extrabold text-[var(--a-ok)]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approved ({card.approvalId})
                </span>
              ) : approvalChoice === "declined" ? (
                <span className="inline-flex min-h-[36px] items-center rounded-lg border border-[var(--a-mute)]/20 bg-[var(--a-bg)] px-3 text-[12px] font-bold text-[var(--a-mute)]">
                  Declined
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setApprovalChoice("approved");
                      onSendPrompt(`YES ${card.approvalId}`);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--a-inv)] px-3.5 py-1.5 text-[12.5px] font-extrabold text-[var(--a-on)] transition hover:bg-[var(--a-inv)]/85 disabled:opacity-40"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm ({card.approvalId})
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setApprovalChoice("declined");
                      onSendPrompt(`NO ${card.approvalId}`);
                    }}
                    className="inline-flex min-h-[38px] items-center rounded-lg border border-[var(--a-mute)]/25 px-3 text-[12px] font-bold text-[var(--a-mute)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)] disabled:opacity-40"
                  >
                    Decline
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3 p-4">
          {card.seatGrid && card.seatGrid.length > 0 && (
            <div className="rounded-lg border border-[var(--a-mute)]/15 bg-[var(--a-bg)] p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-[var(--a-mute)]">
                <span>LIVE SEAT MAP (SCREEN ABOVE)</span>
                <span className="flex items-center gap-3">
                  <span className="text-[var(--a-ok)]">● Held</span>
                  <span className="text-[var(--a-ink)]">○ Open</span>
                  <span className="text-[var(--a-edge)]">× Taken</span>
                </span>
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {card.seatGrid.map((s) =>
                  s.status === "available" ? (
                    <button
                      key={s.id}
                      type="button"
                      disabled={busy || approvalChoice !== "pending"}
                      onClick={() => onSendPrompt(`Hold seat ${s.id} for ${card.venueName}`)}
                      title={`Hold seat ${s.id}`}
                      className="rounded border border-[var(--a-mute)]/25 bg-[var(--a-bar)] py-1 text-center font-mono text-[11px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)] disabled:opacity-50"
                    >
                      {s.id}
                    </button>
                  ) : (
                    <div
                      key={s.id}
                      className={`rounded py-1 text-center font-mono text-[11px] font-bold ${
                        s.status === "held"
                          ? "border border-[var(--a-ok)]/60 bg-[var(--a-ok)]/25 text-[var(--a-ok)]"
                          : "bg-[var(--a-mod)] text-[var(--a-edge)] line-through"
                      }`}
                    >
                      {s.id}
                    </div>
                  )
                )}
              </div>
            </div>
          )}

          {card.slots && card.slots.length > 0 && !card.seatGrid && (
            <div className="flex flex-wrap gap-1.5">
              {card.slots.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  disabled={busy || slot === card.slotLabel || approvalChoice !== "pending"}
                  onClick={() => onSendPrompt(`Book ${card.venueName} at ${slot}`)}
                  className={`rounded-lg px-2.5 py-1 text-[12px] font-bold transition ${
                    slot === card.slotLabel
                      ? "bg-[var(--a-inv)] text-[var(--a-on)]"
                      : "border border-[var(--a-mute)]/20 bg-[var(--a-bg)] text-[var(--a-mute)] hover:border-[var(--a-ink)] hover:text-[var(--a-ink)] disabled:opacity-50"
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          )}

          <div className="space-y-1.5 rounded-lg border border-[var(--a-mute)]/15 bg-[var(--a-bg)] p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--a-mute)]">
              Agent-to-Agent Transcript
            </div>
            {card.transcript.map((step, i) => (
              <div key={i} className="text-[12px] leading-snug text-[var(--a-ink)]">
                <span className="font-bold text-[var(--a-ink)]">{step.from} → {step.to}</span>{" "}
                <span className="rounded bg-[var(--a-card)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--a-mute)]">{step.step}</span>{" "}
                <span>{step.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (card.type === "watcher") {
    return (
      <div className="relative mt-12 rounded-[18px] bg-[var(--a-card)]">
        <CardTop scene="watch" badge={["busy", "On the lookout"]} title={`Watching ${card.domain}`} meta={card.lastCheckedAt ? `Checked ${ago(card.lastCheckedAt)}` : "Checked every 5 minutes"} />
        {(card.was || card.now) && (
          <div className="space-y-1 px-4 py-3 text-[13px] text-[var(--a-ink)]">
            {card.was && <div className="text-[14px] font-semibold text-[var(--a-mute)]">Was <s>{card.was}</s></div>}
            {card.now && <div className="text-[20px] font-extrabold">Now {card.now}</div>}
          </div>
        )}
      </div>
    );
  }

  if (card.type === "plan") {
    return (
      <div className="relative mt-12 rounded-[18px] bg-[var(--a-card)]">
        <CardTop scene="day" title={card.horizonLabel} meta={`${card.totalEvents} event${card.totalEvents === 1 ? "" : "s"} · ${card.connected ? "Google Calendar" : "Annie reminders"}`} />
        <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-2">
          <MonthlyCalendarWidget monthIso={card.monthIso} events={card.events ?? []} onAskDraft={onAskDraft} />
          <div className="annie-scroll max-h-[320px] space-y-2.5 overflow-y-auto">
            {card.sections.map((sec) => (
              <div key={sec.title} className="rounded-lg border border-[var(--a-mute)]/15 bg-[var(--a-bg)] p-3">
                <div className="text-[11.5px] font-extrabold uppercase tracking-wider text-[var(--a-mute)]">{sec.title}</div>
                <ul className="mt-2 space-y-1.5 text-[12.5px] leading-snug text-[var(--a-ink)]">
                  {sec.items.map((it, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--a-inv)]/70" />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        {card.suggestedPrompts && card.suggestedPrompts.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-t border-[var(--a-mute)]/15 bg-[var(--a-bg)]/60 px-4 py-2.5">
            {card.suggestedPrompts.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onSendPrompt(p)}
                className="min-h-[32px] rounded-lg border border-[var(--a-mute)]/20 bg-[var(--a-bar)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)]"
              >
                {p}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (card.type === "currency") {
    return (
      <div className="relative mt-12 rounded-[18px] bg-[var(--a-card)]">
        <CardTop scene="money" codes={[card.from, card.to]} title={`${card.from} to ${card.to}`} meta={`${card.source} · ${card.date}`} figure={`${card.converted.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${card.to}`} note={`for ${card.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${card.from}`} />
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <span className="font-mono text-[12px] text-[var(--a-mute)]">1 {card.from} = {card.rate.toFixed(4)} {card.to}</span>
          <button type="button" disabled={busy} onClick={() => onSendPrompt(`Convert ${card.amount} ${card.to} to ${card.from}`)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--a-mute)]/30 px-4 text-[12.5px] font-bold text-[var(--a-ink)] disabled:opacity-40">
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Swap
          </button>
        </div>
      </div>
    );
  }

  if (card.type === "search") {
    return (
      <div className="relative mt-12 rounded-[18px] bg-[var(--a-card)]">
        <CardTop scene="search" title={card.query} meta={card.source} />
        <div className="annie-scroll max-h-[300px] divide-y divide-[var(--a-mute)]/10 overflow-y-auto">
          {card.results.map((r) => {
            const href = safeHref(r.url);
            return (
              <div key={r.url} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-[var(--a-card)]/60">
                <div className="min-w-0 flex-1">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-[var(--a-ink)] hover:underline"
                    >
                      <span className="truncate">{r.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 text-[var(--a-mute)]" />
                    </a>
                  ) : (
                    <span className="truncate text-[13.5px] font-bold text-[var(--a-ink)]">{r.title}</span>
                  )}
                  <div className="text-[11px] font-semibold text-[var(--a-mute)]">{r.domain}</div>
                  {r.snippet && <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--a-ink)]">{r.snippet}</p>}
                </div>
                {href && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onSendPrompt(`Browse ${href}`)}
                    className="shrink-0 rounded-lg border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-2.5 py-1.5 text-[11.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)] disabled:opacity-40"
                  >
                    Open
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (card.type === "reminder") {
    const button = "min-h-[48px] flex-1 rounded-full px-4 text-[14.5px] font-extrabold disabled:opacity-50";
    return (
      <div className="relative mt-12 w-full rounded-[18px] bg-[#1b1d22] text-[#f4f6f8]">
        <CardTop scene="reminder" title={card.title} badge={["watch", "On the lookout"]} figure={new Date(card.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} note={card.when} />
        <div className="flex gap-2 p-3">
          <button type="button" disabled={busy} onClick={() => onSendPrompt(`Undo reminder ${card.reminderId}`)} className={`${button} border border-white/20`}>Undo</button>
          <button type="button" disabled={busy} onClick={() => onAskDraft(`Move "${card.title}" to `)} className={`${button} bg-[#f4f6f8] text-[#14161b]`}>Change</button>
        </div>
      </div>
    );
  }

  if (card.type === "todo") {
    return <TodoCard card={card} busy={busy} onSend={onSendPrompt} />;
  }

  if (card.type === "secure_login") {
    return <SecureLoginCard site={card.site} then={card.then} busy={busy} onSend={onSendPrompt} />;
  }

  if (card.type === "file") {
    const href = safeHref(card.url);
    return (
      <div className="relative mt-12 w-full rounded-[18px] bg-[#1b1d22] text-[#f4f6f8]">
        <CardTop scene="file" title={card.name} meta={`${card.format === "pdf" ? "PDF" : card.format === "pptx" ? "Slides" : "Word document"} · the link works for 7 days`} />
        {href && (
          <div className="p-3">
            <a href={href} className="flex min-h-[48px] items-center justify-center rounded-full bg-[#f4f6f8] px-4 text-[14.5px] font-extrabold text-[#14161b]">Download</a>
          </div>
        )}
      </div>
    );
  }

  if (card.type === "email_detail") {
    return (
      <div className="relative mt-12 rounded-[18px] bg-[var(--a-card)]">
        <CardTop scene="mail" title={card.subject} meta={`From ${card.from}${card.date ? ` · ${card.date}` : ""}`} />
        <div className="annie-scroll max-h-[240px] overflow-y-auto px-4 py-3 text-[12.5px] leading-relaxed text-[var(--a-ink)] whitespace-pre-wrap">
          {card.excerpt}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--a-mute)]/15 bg-[var(--a-bg)]/60 px-4 py-2.5">
          {card.links &&
            card.links.slice(0, 2).map((u) => {
              const href = safeHref(u);
              if (!href) return null;
              let host = href;
              try {
                host = new URL(href).hostname.replace(/^www\./, "");
              } catch {
                // ignore
              }
              return (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--a-mute)]/25 bg-[var(--a-bar)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)]"
                >
                  <ExternalLink className="h-3 w-3" />
                  {host}
                </a>
              );
            })}
          {card.searchPrompt && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onSendPrompt(card.searchPrompt!)}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--a-mute)]/20 px-2.5 py-1 text-[11.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)] disabled:opacity-40"
            >
              <Search className="h-3 w-3" />
              Search web for more
            </button>
          )}
        </div>
      </div>
    );
  }

  if (card.type === "email_draft") {
    // As the mockup: the letter on white paper, then the two choices. Nothing goes until Send.
    const pill = "min-h-[48px] flex-1 rounded-full px-4 text-[15px] font-extrabold disabled:opacity-40";
    return (
      <div className="relative mt-12 rounded-[18px] bg-[var(--a-card)] pb-4">
        <CardTop scene="mail" title="Send this email?" badge={approvalChoice !== "pending" ? (approvalChoice === "approved" ? ["ok", "You said yes"] : ["off", "Not sending"]) : ["wait", "Needs your OK"]} />
        <div className="mx-4 mt-3 rounded-[12px] bg-[#FFFDF9] px-4 py-1 text-[#14161B]">
          <div className="flex gap-4 border-b border-[#14161B]/10 py-2.5 text-[14.5px]"><span className="w-[58px] font-semibold text-[#5B6270]">To</span><b className="min-w-0 break-all">{card.to}</b></div>
          <div className="flex gap-4 border-b border-[#14161B]/10 py-2.5 text-[14.5px]"><span className="w-[58px] font-semibold text-[#5B6270]">Subject</span><b className="min-w-0">{card.subject}</b></div>
          <div className="annie-scroll max-h-[220px] overflow-y-auto whitespace-pre-wrap py-3 text-[15px] font-semibold leading-relaxed">{card.body}</div>
        </div>
        {approvalChoice !== "pending" ? (
          <p className="mx-5 mt-3 text-[14px] font-semibold text-[var(--a-mute)]">{approvalChoice === "approved" ? "Annie is sending it." : "Nothing was sent."}</p>
        ) : (
          <>
            <p className="mx-5 mt-3 text-[14px] font-semibold text-[var(--a-mute)]">Nothing is sent until you tap Send.</p>
            <div className="mx-4 mt-3 flex gap-2">
              <button type="button" disabled={busy} onClick={() => { setApprovalChoice("approved"); onSendPrompt(`YES ${card.approvalId}`); }} className={`${pill} bg-[var(--a-inv)] text-[var(--a-on)]`}>Send</button>
              <button type="button" disabled={busy} onClick={() => { setApprovalChoice("declined"); onSendPrompt(`NO ${card.approvalId}`); }} className={`${pill} border border-[var(--a-edge)]`}>Don’t send</button>
            </div>
          </>
        )}
      </div>
    );
  }


  if (card.type === "subscriptions") {
    const burnEntries = Object.entries(card.monthlyBurn);
    return (
      <div className="relative mt-12 rounded-[18px] bg-[var(--a-card)]">
        <CardTop scene="spend" title="Subscriptions" figure={burnEntries.map(([cur, amt]) => `${amt.toFixed(2)} ${cur}`).join(" + ") || undefined} note={burnEntries.length ? "a month" : undefined} />
        {card.items.length === 0 ? (
          <div className="px-4 py-3 text-[13px] text-[var(--a-mute)]">No recurring subscriptions tracked yet.</div>
        ) : (
          <div className="annie-scroll max-h-[260px] divide-y divide-[var(--a-mute)]/10 overflow-y-auto">
            {card.items.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-[13.5px] font-bold text-[var(--a-ink)]">{s.vendor}</div>
                  <div className="text-[11.5px] text-[var(--a-mute)]">
                    {s.cadence}
                    {s.nextRenewalAt ? ` · renews ${new Date(s.nextRenewalAt).toLocaleDateString()}` : ""}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[13px] font-extrabold text-[var(--a-ink)]">
                  {s.amount} {s.currency}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Daily briefing card
  if (card.type === "automation") {
    const mapsHref = safeHref(card.mapsUrl);
    return (
      <div className="mt-3 rounded-xl border border-[var(--a-mute)]/22 bg-[var(--a-bg)] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-wider text-[var(--a-mute)]">
            <ListChecks className="h-3.5 w-3.5 text-[var(--a-ink)]" />
            <span>Autopilot · {card.kind.replace(/_/g, " ")}</span>
          </div>
          <span className="rounded-full border border-[var(--a-ink)]/30 bg-[var(--a-card)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--a-ink)]">
            {card.status}
          </span>
        </div>
        <div className="mt-2 text-[14.5px] font-bold text-[var(--a-ink)]">{card.title}</div>
        {card.nextRunAt && (
          <div className="mt-1 text-[12px] text-[var(--a-mute)]">
            Next trigger: {new Date(card.nextRunAt).toLocaleString()}
          </div>
        )}
        {card.webhookPath && (
          <div className="mt-1.5 truncate rounded-lg border border-[var(--a-mute)]/18 bg-[var(--a-bar)] px-2.5 py-1 font-mono text-[11px] text-[var(--a-ink)]">
            POST {card.webhookPath}
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {mapsHref && (
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--a-inv)] px-3 py-1.5 text-[12px] font-extrabold text-[var(--a-on)] transition hover:bg-[var(--a-ink)]"
            >
              <MapPin className="h-3.5 w-3.5" />
              Open Maps Directions
            </a>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => onSendPrompt("Show my automations")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--a-mute)]/25 bg-[var(--a-card)] px-3 py-1.5 text-[12px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)]/50 disabled:opacity-50"
          >
            View All Routines
          </button>
        </div>
      </div>
    );
  }

  const showWeather = Boolean(card.weather) && !hiddenSections.includes("weather");
  const showInbox = !hiddenSections.includes("inbox");
  const showSchedule = card.events.length > 0 && !hiddenSections.includes("schedule");
  const showHoliday = Boolean(card.holiday) && !hiddenSections.includes("holiday");
  const showSpend = typeof card.monthlySpendUsd === "number" && card.monthlySpendUsd > 0 && !hiddenSections.includes("expenses");
  const hasCritical = (card.pendingApprovalsCount ?? 0) > 0;

  return (
    <div className="relative mt-12 rounded-[18px] bg-[var(--a-card)]">
      <CardTop scene="day" title="Today" meta="Your brief" figure={showWeather && card.weather ? `${Math.round(card.weather.tempC)}°C` : undefined} />
      <div className="space-y-2.5 p-4">
      {/* Tier 1: Critical Decisions */}
      {hasCritical && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--a-wait)]/35 bg-[var(--a-wait)]/10 px-3 py-2.5">
          <div className="text-[12.5px] font-bold text-[var(--a-wait)]">
            {card.pendingApprovalsCount} pending approval{card.pendingApprovalsCount === 1 ? "" : "s"} awaiting your decision
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onSendPrompt("/autopilot")}
            className="min-h-[32px] rounded-lg bg-[var(--a-inv)] px-3 text-[11.5px] font-extrabold text-[var(--a-on)] transition hover:bg-[var(--a-inv)]/85 disabled:opacity-40"
          >
            Review Now
          </button>
        </div>
      )}

      {/* Tier 2: Momentum & Prep */}
      <div className="grid grid-cols-2 gap-2.5">
        {showWeather && card.weather && (
          <div className="rounded-lg border border-[var(--a-mute)]/15 bg-[var(--a-card)]/70 p-3">
            <div className="flex items-center justify-between gap-1 text-[11.5px] font-bold text-[var(--a-mute)]">
              <span className="flex items-center gap-1.5">
                <CloudSun className="h-3.5 w-3.5" />
                Weather
              </span>
              <button
                type="button"
                onClick={() => void sendDigestFeedback("weather", "mute")}
                className="text-[10.5px] text-[var(--a-mute)]/80 hover:text-[var(--a-ink)]"
                title="Show less weather in briefs"
              >
                Less
              </button>
            </div>
            <div className="mt-1 text-[17px] font-extrabold text-[var(--a-ink)]">{card.weather.tempC}°C</div>
            <div className="text-[12px] text-[var(--a-ink)]">
              {card.weather.rainProbability}% rain · {card.weather.summary}
            </div>
          </div>
        )}
        {showInbox && (
          <div className="rounded-lg border border-[var(--a-mute)]/15 bg-[var(--a-card)]/70 p-3">
            <div className="flex items-center justify-between gap-1 text-[11.5px] font-bold text-[var(--a-mute)]">
              <span className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" />
                Inbox
              </span>
              <button
                type="button"
                onClick={() => void sendDigestFeedback("inbox", "snooze_2h")}
                className="text-[10.5px] text-[var(--a-mute)]/80 hover:text-[var(--a-ink)]"
                title="Snooze inbox summary for 2 hours"
              >
                Snooze 2h
              </button>
            </div>
            <button
              type="button"
              onClick={() => onSendPrompt("Check my unread emails")}
              className="mt-1 block w-full text-left"
            >
              <div className="text-[17px] font-extrabold text-[var(--a-ink)]">
                {card.unreadCount !== null ? `${card.unreadCount} unread` : "Not linked"}
              </div>
              <div className="text-[12px] text-[var(--a-ink)]">Tap to check mail</div>
            </button>
          </div>
        )}
      </div>

      {showSchedule && (
        <div className="rounded-lg border border-[var(--a-mute)]/15 bg-[var(--a-card)]/50 p-3">
          <div className="flex items-center justify-between text-[11.5px] font-bold text-[var(--a-mute)]">
            <span>Upcoming Schedule</span>
            <button
              type="button"
              onClick={() => void sendDigestFeedback("schedule", "snooze_2h")}
              className="text-[10.5px] hover:text-[var(--a-ink)]"
            >
              Snooze 2h
            </button>
          </div>
          <div className="mt-1.5 space-y-1">
            {card.events.slice(0, 3).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between gap-2 text-[13px]">
                <span className="truncate font-bold text-[var(--a-ink)]">{ev.title}</span>
                <span className="shrink-0 text-[12px] text-[var(--a-mute)]">{ev.timeLabel}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tier 3: Ambient Radar (Collapsed by Default) */}
      {(showHoliday || showSpend) && (
        <div className="rounded-lg border border-[var(--a-mute)]/12 bg-[var(--a-bar)]/70">
          <button
            type="button"
            onClick={() => setAmbientOpen((v) => !v)}
            aria-expanded={ambientOpen}
            className="flex w-full items-center justify-between px-3 py-2 text-[11.5px] font-bold text-[var(--a-mute)] hover:text-[var(--a-ink)]"
          >
            <span>Ambient Radar &amp; Digest Controls</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${ambientOpen ? "rotate-180" : ""}`} />
          </button>
          {ambientOpen && (
            <div className="space-y-2 border-t border-[var(--a-mute)]/10 px-3 py-2.5 text-[12px] text-[var(--a-mute)]">
              {showHoliday && card.holiday && (
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Next holiday: <strong className="text-[var(--a-ink)]">{card.holiday.name}</strong> ({card.holiday.date})
                  </span>
                  <button
                    type="button"
                    onClick={() => void sendDigestFeedback("holiday", "mute")}
                    className="text-[11px] hover:text-[var(--a-ink)]"
                  >
                    Less of this
                  </button>
                </div>
              )}
              {showSpend && (
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Month spend: <strong className="text-[var(--a-ink)]">${card.monthlySpendUsd!.toFixed(2)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onSendPrompt("My expenses this month")}
                    className="text-[11px] font-bold text-[var(--a-ink)] hover:text-[var(--a-ink)]"
                  >
                    Breakdown
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {hiddenSections.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-[var(--a-mute)]">
          <span>Hidden:</span>
          {hiddenSections.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => void sendDigestFeedback(s, "unmute")}
              className="rounded-md border border-[var(--a-mute)]/25 bg-[var(--a-bar)] px-2.5 py-1 text-[11px] font-semibold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)]"
            >
              Restore {s}
            </button>
          ))}
        </div>
      )}

      {digestFeedbackNote && (
        <div role="status" className="text-[11.5px] font-semibold text-[var(--a-ink)]">
          {digestFeedbackNote}
        </div>
      )}
    </div>
    </div>
  );
}
