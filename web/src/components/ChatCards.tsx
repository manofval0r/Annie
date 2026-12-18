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

interface ChatCardProps {
  card: UiCard;
  busy?: boolean;
  onAskDraft: (draft: string) => void;
  onSendPrompt: (prompt: string) => void;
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
    <div className="rounded-lg border border-[#A8B0B8]/15 bg-[#0D0E11] p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12.5px] font-extrabold text-[#F4F6F8]">{monthName}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="grid h-7 w-7 place-items-center rounded-md border border-[#A8B0B8]/20 text-[#D6DCE2] hover:border-[#F4F6F8]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="grid h-7 w-7 place-items-center rounded-md border border-[#A8B0B8]/20 text-[#D6DCE2] hover:border-[#F4F6F8]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-bold text-[#A8B0B8]">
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
                  ? "bg-[#F4F6F8] text-[#0D0E11]"
                  : isToday
                  ? "border border-[#F4F6F8]/60 bg-[#1A1C20] text-[#F4F6F8]"
                  : "text-[#D6DCE2] hover:bg-[#1A1C20]"
              }`}
            >
              <span>{day}</span>
              {hasEvents && (
                <span
                  className={`mt-0.5 h-1 w-1 rounded-full ${isSelected ? "bg-[#0D0E11]" : "bg-emerald-400"}`}
                />
              )}
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#A8B0B8]/15 pt-2 text-[12px]">
          <div className="min-w-0 flex-1 text-[#D6DCE2]">
            {selectedEvents.length > 0 ? (
              <span className="font-semibold">
                {selectedLabel}: {selectedEvents.map((e) => e.title).join(", ")}
              </span>
            ) : (
              <span className="text-[#A8B0B8]">{selectedLabel} is open</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onAskDraft(`Schedule an event on ${selectedLabel}: `)}
            className="inline-flex items-center gap-1 rounded-md border border-[#A8B0B8]/25 px-2 py-1 text-[11px] font-bold text-[#F4F6F8] hover:border-[#F4F6F8]"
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
      <div className="mt-3 rounded-xl border border-[#D6DCE2]/25 bg-[#0D0E11] p-4">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#F4F6F8] text-[#0D0E11]">
            <PlugZap className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-extrabold text-[#F4F6F8]">{card.title}</div>
            <p className="mt-1 text-[13px] leading-snug text-[#A8B0B8]">{card.description}</p>
            {href && (
              <a
                href={href}
                className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#F4F6F8] px-5 text-[13px] font-bold text-[#0D0E11] transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8]"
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
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[#A8B0B8]/20 bg-[#0D0E11]">
        <div className="flex items-center justify-between border-b border-[#A8B0B8]/15 px-4 py-2.5">
          <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#F4F6F8]">
            <Calendar className="h-4 w-4 text-[#D6DCE2]" />
            <span>{card.rangeLabel}</span>
            <span className="font-semibold text-[#A8B0B8]">· {card.events.length}</span>
          </div>
          <button
            type="button"
            onClick={() => onAskDraft("Add to my Google Calendar: ")}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#A8B0B8]/25 px-3 text-[12px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8]"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
        {card.events.length === 0 ? (
          <div className="px-4 py-3 text-[13px] text-[#A8B0B8]">Nothing scheduled for {card.rangeLabel.toLowerCase()}.</div>
        ) : (
          <div className="annie-scroll max-h-[280px] divide-y divide-[#A8B0B8]/10 overflow-y-auto">
            {card.events.map((ev) => (
              <div key={ev.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[14px] font-bold text-[#F4F6F8]">{ev.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12.5px] text-[#A8B0B8]">
                    <span>{ev.timeLabel}</span>
                    {ev.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {ev.location}
                      </span>
                    )}
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-bold text-[#A8B0B8]">
                  {ev.source === "google" ? "Google" : "Annie"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (card.type === "emails") {
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[#A8B0B8]/20 bg-[#0D0E11]">
        <div className="flex items-center justify-between border-b border-[#A8B0B8]/15 px-4 py-2.5">
          <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#F4F6F8]">
            <Mail className="h-4 w-4 text-[#D6DCE2]" />
            <span>{card.label ? `Gmail · ${card.label}` : "Unread Inbox"}</span>
            <span className="font-semibold text-[#A8B0B8]">· {card.unreadCount}</span>
          </div>
        </div>
        {card.items.length === 0 ? (
          <div className="px-4 py-3 text-[13px] text-[#A8B0B8]">Zero unread messages.</div>
        ) : (
          <div className="annie-scroll max-h-[300px] divide-y divide-[#A8B0B8]/10 overflow-y-auto">
            {card.items.map((item) => {
              const open = expandedId === item.id;
              return (
                <div
                  key={item.id}
                  className="px-4 py-3 text-left transition hover:bg-[#1A1C20]/60"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : item.id)}
                    className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13.5px] font-bold text-[#F4F6F8]">{item.subject}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 text-[#A8B0B8] transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                      />
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[12px] text-[#A8B0B8]">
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
                        <p className="mt-2 border-t border-[#A8B0B8]/15 pt-2 text-[12.5px] leading-relaxed text-[#D6DCE2]">
                          {item.snippet || "No preview text."}
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onSendPrompt(`Read the full email about ${item.subject}`)}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#A8B0B8]/25 bg-[#16181E] px-2.5 py-1 text-[11.5px] font-bold text-[#F4F6F8] transition hover:border-[#F4F6F8] disabled:opacity-40"
                          >
                            <Mail className="h-3 w-3" />
                            Read full email
                          </button>
                          <button
                            type="button"
                            onClick={() => onAskDraft(`Draft a reply to ${item.from} about "${item.subject}" saying `)}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#A8B0B8]/20 bg-transparent px-2.5 py-1 text-[11.5px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8]"
                          >
                            Reply
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onSendPrompt(`Star the email about ${item.subject}`)}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#A8B0B8]/20 bg-transparent px-2.5 py-1 text-[11.5px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8] disabled:opacity-40"
                          >
                            Star
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onSendPrompt(`Search the web for ${item.subject} ${item.from}`)}
                            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#A8B0B8]/20 bg-transparent px-2.5 py-1 text-[11.5px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8] disabled:opacity-40"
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
      <div className="mt-3 rounded-xl border border-[#A8B0B8]/20 bg-[#14161B] p-4">
        <div className="mb-2.5 flex items-center gap-2 text-[13px] font-extrabold text-[#F4F6F8]">
          <Newspaper className="h-4 w-4 text-[#D6DCE2]" />
          <span>Choose your news beat</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {card.options.map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => onSendPrompt(opt.prompt)}
              className="min-h-[42px] rounded-xl border border-[#A8B0B8]/25 bg-[#0D0E11] px-3 py-2 text-[12.5px] font-bold text-[#F4F6F8] transition hover:border-[#F4F6F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8]"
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
      <div className="mt-3 overflow-hidden rounded-xl border border-[#A8B0B8]/25 bg-[#121419]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#A8B0B8]/15 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-[#D6DCE2]" />
            {browserHref ? (
              <a
                href={browserHref}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-[13px] font-bold text-[#F4F6F8] hover:underline"
              >
                {card.title || card.domain}
              </a>
            ) : (
              <span className="truncate text-[13px] font-bold text-[#F4F6F8]">{card.title || card.domain}</span>
            )}
          </div>
          <span className="shrink-0 rounded-md border border-[#A8B0B8]/25 bg-[#0D0E11] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#D6DCE2]">
            {card.mode === "headless-chromium" ? "Headless Chromium" : "Safe Fetch"} · {card.latencyMs}ms
          </span>
        </div>
        {card.screenshotDataUrl && (
          <div className="border-b border-[#A8B0B8]/15 bg-[#0D0E11]">
            <img
              src={card.screenshotDataUrl}
              alt={`Live browser capture of ${card.domain}`}
              className="max-h-56 w-full object-cover object-top"
            />
          </div>
        )}
        <div className="space-y-2 p-3.5">
          {card.handoffReason && browserHref && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#F4F6F8]/25 bg-[#1A1C20] px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-extrabold text-[#F4F6F8]">
                  {card.handoffReason === "payment_required"
                    ? "Paused at Checkout (Payments Blocked)"
                    : card.handoffReason === "captcha_challenge"
                      ? "Human Verification Required"
                      : "Take Over in Browser"}
                </div>
                <div className="text-[11.5px] text-[#A8B0B8]">
                  {card.stepsCount ? `Completed ${card.stepsCount} step${card.stepsCount === 1 ? "" : "s"} · ` : ""}
                  Continue directly on {card.domain} to finish safely.
                </div>
              </div>
              <a
                href={browserHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-[#F4F6F8] px-3.5 py-1.5 text-[12px] font-extrabold text-[#0D0E11] transition hover:bg-white"
              >
                Finish in Browser
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
          {card.suspicions && card.suspicions.length > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-[12px] font-semibold text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              Quarantined {card.suspicions.length} prompt-injection pattern(s) on this page.
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {card.requiresAuth && (
              <button
                type="button"
                onClick={() => setShowAuthForm((v) => !v)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F4F6F8] px-3 py-1.5 text-[12px] font-extrabold text-[#0D0E11] transition hover:bg-white"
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
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 text-[12px] font-bold text-emerald-200 transition hover:border-emerald-300"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Session Active · Forget
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => onSendPrompt(`Watch ${card.url} for changes`)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#A8B0B8]/25 bg-[#0D0E11] px-3 py-1.5 text-[12px] font-bold text-[#F4F6F8] transition hover:border-[#F4F6F8] disabled:opacity-40"
            >
              <Eye className="h-3.5 w-3.5" />
              Watch in background (5m Cron)
            </button>
          </div>

          {showAuthForm && (
            <div className="mt-2 space-y-2.5 rounded-lg border border-[#A8B0B8]/25 bg-[#0D0E11] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-extrabold text-[#F4F6F8]">
                  Save Encrypted Session for {card.domain}
                </span>
                <a
                  href={`https://${card.domain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#D6DCE2] hover:text-[#F4F6F8] hover:underline"
                >
                  1. Open {card.domain} to Sign In
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="text-[11.5px] leading-relaxed text-[#A8B0B8]">
                2. Copy your session cookie header (DevTools → Network/Application → Cookies, or Cookie-Editor JSON) and paste below. Annie encrypts it with AES-256-GCM and never sends it to any LLM.
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  type="password"
                  value={cookieDraft}
                  onChange={(e) => setCookieDraft(e.target.value)}
                  placeholder="Paste cookie header (name=value; ...) or Cookie-Editor JSON"
                  className="min-w-0 flex-1 rounded-lg border border-[#A8B0B8]/25 bg-[#16181E] px-3 py-2 text-[12px] text-[#F4F6F8] placeholder-[#A8B0B8]/70 outline-none focus:border-[#F4F6F8]"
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
                  className="min-h-[36px] rounded-lg bg-[#F4F6F8] px-3.5 text-[12px] font-extrabold text-[#0D0E11] disabled:opacity-40"
                >
                  Save &amp; Retry
                </button>
              </div>
            </div>
          )}
          {authStatus && <div className="text-[11.5px] font-semibold text-[#D6DCE2]">{authStatus}</div>}
        </div>
      </div>
    );
  }

  if (card.type === "weather") {
    const plain = (
      <div className="mt-3 flex items-center gap-4 rounded-xl border border-[#A8B0B8]/25 bg-[#121419] p-4">
        <div className="text-[44px] font-black leading-none tracking-tight text-[#F4F6F8]">{Math.round(card.tempC)}°</div>
        <div className="min-w-0 text-[13px] text-[#A8B0B8]">
          <div className="truncate text-[15px] font-extrabold text-[#F4F6F8]">{card.place}</div>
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
    const link = card.payUrl && /^https:\/\//i.test(card.payUrl) ? card.payUrl : null;
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[#A8B0B8]/25 bg-[#121419]">
        <div className="flex items-center justify-between gap-3 border-b border-[#A8B0B8]/15 px-4 py-3">
          <div className="min-w-0 truncate text-[13.5px] font-extrabold text-[#F4F6F8]">{card.cinemaName}</div>
          {(card.confirmation || card.amount) && (
            <div className="shrink-0 text-[15px] font-black text-[#F4F6F8]">{card.confirmation ?? card.amount}</div>
          )}
        </div>
        <ul className="space-y-1 px-4 py-3 text-[12.5px]">
          {card.steps.map((st, i) => (
            <li key={i} className="flex justify-between gap-3 text-[#D6DCE2]">
              <span className="min-w-0">{st.text}</span>
              <span className={st.done ? "text-emerald-300" : "text-[#A8B0B8]"}>{st.done ? "Done" : "Waiting"}</span>
            </li>
          ))}
        </ul>
        <div className="border-t border-[#A8B0B8]/15 px-4 py-3 text-[12.5px] text-[#A8B0B8]">
          {card.message}
          {card.state === "paying" && link && (
            <a href={link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-[40px] items-center rounded-lg bg-[#F4F6F8] px-4 text-[13px] font-extrabold text-[#0D0E11]">
              Open pay page
            </a>
          )}
        </div>
      </div>
    );
  }

  if (card.type === "a2a") {
    const VenueIcon = card.venueType === "cinema" ? Ticket : card.venueType === "restaurant" ? Utensils : Bot;
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[#A8B0B8]/25 bg-[#121419]">
        {card.simulated && (
          <div className="border-b border-amber-400/25 bg-amber-500/10 px-4 py-2 text-[12px] font-bold text-amber-200">
            Demo only. Nothing was held or booked.
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#A8B0B8]/15 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#F4F6F8] text-[#0D0E11]">
              <VenueIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-extrabold text-[#F4F6F8]">{card.venueName}</div>
              <div className="truncate text-[11.5px] text-[#A8B0B8]">
                A2A v1.0 · {card.agentName} · {card.slotLabel} · {card.seatsOrParty}
              </div>
            </div>
          </div>
          {card.approvalId && (
            <div className="flex items-center gap-1.5">
              {approvalChoice === "approved" ? (
                <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 text-[12px] font-extrabold text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approved ({card.approvalId})
                </span>
              ) : approvalChoice === "declined" ? (
                <span className="inline-flex min-h-[36px] items-center rounded-lg border border-[#A8B0B8]/20 bg-[#0D0E11] px-3 text-[12px] font-bold text-[#A8B0B8]">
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
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F4F6F8] px-3.5 py-1.5 text-[12.5px] font-extrabold text-[#0D0E11] transition hover:bg-white disabled:opacity-40"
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
                    className="inline-flex min-h-[38px] items-center rounded-lg border border-[#A8B0B8]/25 px-3 text-[12px] font-bold text-[#A8B0B8] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8] disabled:opacity-40"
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
            <div className="rounded-lg border border-[#A8B0B8]/15 bg-[#0D0E11] p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-[#A8B0B8]">
                <span>LIVE SEAT MAP (SCREEN ABOVE)</span>
                <span className="flex items-center gap-3">
                  <span className="text-emerald-300">● Held</span>
                  <span className="text-[#D6DCE2]">○ Open</span>
                  <span className="text-[#6B7280]">× Taken</span>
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
                      className="rounded border border-[#A8B0B8]/25 bg-[#161920] py-1 text-center font-mono text-[11px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8] disabled:opacity-50"
                    >
                      {s.id}
                    </button>
                  ) : (
                    <div
                      key={s.id}
                      className={`rounded py-1 text-center font-mono text-[11px] font-bold ${
                        s.status === "held"
                          ? "border border-emerald-400/60 bg-emerald-500/25 text-emerald-200"
                          : "bg-[#1F2229] text-[#6B7280] line-through"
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
                      ? "bg-[#F4F6F8] text-[#0D0E11]"
                      : "border border-[#A8B0B8]/20 bg-[#0D0E11] text-[#A8B0B8] hover:border-[#F4F6F8] hover:text-[#F4F6F8] disabled:opacity-50"
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          )}

          <div className="space-y-1.5 rounded-lg border border-[#A8B0B8]/15 bg-[#0D0E11] p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#A8B0B8]">
              Agent-to-Agent Transcript
            </div>
            {card.transcript.map((step, i) => (
              <div key={i} className="text-[12px] leading-snug text-[#D6DCE2]">
                <span className="font-bold text-[#F4F6F8]">{step.from} → {step.to}</span>{" "}
                <span className="rounded bg-[#1A1C20] px-1.5 py-0.5 font-mono text-[10.5px] text-[#A8B0B8]">{step.step}</span>{" "}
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
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#A8B0B8]/25 bg-[#121419] p-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#0D0E11] text-emerald-300 border border-emerald-400/30">
            <Eye className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-bold text-[#F4F6F8]">{card.domain}</div>
            <div className="font-mono text-[11px] text-[#A8B0B8]">
              {card.id} · 5m Cron · hash {card.lastHash}
            </div>
            {(card.was || card.now) && (
              <div className="mt-1 text-[11.5px] text-[#D6DCE2]">
                {card.was && <span>Was: {card.was} </span>}
                {card.now && <span>Now: {card.now}</span>}
              </div>
            )}
            {card.lastCheckedAt && <div className="text-[11px] text-[#A8B0B8]">Last checked {new Date(card.lastCheckedAt).toLocaleString()}</div>}
          </div>
        </div>
        <span className="rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[11.5px] font-bold text-emerald-200">
          Watching Live
        </span>
      </div>
    );
  }

  if (card.type === "plan") {
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[#A8B0B8]/25 bg-[#121419]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#A8B0B8]/15 px-4 py-3">
          <div className="flex items-center gap-2 text-[13.5px] font-extrabold text-[#F4F6F8]">
            <ListChecks className="h-4 w-4 text-[#D6DCE2]" />
            <span>{card.horizonLabel}</span>
          </div>
          <span className="rounded-md border border-[#A8B0B8]/25 bg-[#0D0E11] px-2 py-0.5 text-[11px] font-bold text-[#D6DCE2]">
            {card.totalEvents} event{card.totalEvents === 1 ? "" : "s"} · {card.connected ? "Google Calendar" : "Annie Reminders"}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-2">
          <MonthlyCalendarWidget monthIso={card.monthIso} events={card.events ?? []} onAskDraft={onAskDraft} />
          <div className="annie-scroll max-h-[320px] space-y-2.5 overflow-y-auto">
            {card.sections.map((sec) => (
              <div key={sec.title} className="rounded-lg border border-[#A8B0B8]/15 bg-[#0D0E11] p-3">
                <div className="text-[11.5px] font-extrabold uppercase tracking-wider text-[#A8B0B8]">{sec.title}</div>
                <ul className="mt-2 space-y-1.5 text-[12.5px] leading-snug text-[#D6DCE2]">
                  {sec.items.map((it, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F4F6F8]/70" />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        {card.suggestedPrompts && card.suggestedPrompts.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-t border-[#A8B0B8]/15 bg-[#0D0E11]/60 px-4 py-2.5">
            {card.suggestedPrompts.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onSendPrompt(p)}
                className="min-h-[32px] rounded-lg border border-[#A8B0B8]/20 bg-[#16181E] px-2.5 py-1 text-[11.5px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8]"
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
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#A8B0B8]/25 bg-[#121419] p-4">
        <div>
          <div className="text-[11.5px] font-bold uppercase tracking-wider text-[#A8B0B8]">
            Live Exchange · {card.source} ({card.date})
          </div>
          <div className="mt-1 text-[20px] font-extrabold tracking-tight text-[#F4F6F8]">
            {card.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} {card.from}{" "}
            <span className="text-[#A8B0B8]">=</span>{" "}
            {card.converted.toLocaleString("en-US", { maximumFractionDigits: 2 })} {card.to}
          </div>
          <div className="mt-0.5 font-mono text-[11.5px] text-[#A8B0B8]">
            1 {card.from} = {card.rate.toFixed(4)} {card.to}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => onSendPrompt(`Convert ${card.amount} ${card.to} to ${card.from}`)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#A8B0B8]/25 bg-[#0D0E11] px-3 py-1.5 text-[12px] font-bold text-[#F4F6F8] transition hover:border-[#F4F6F8] disabled:opacity-40"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          Flip
        </button>
      </div>
    );
  }

  if (card.type === "search") {
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[#A8B0B8]/25 bg-[#121419]">
        <div className="flex items-center justify-between border-b border-[#A8B0B8]/15 px-4 py-2.5">
          <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#F4F6F8]">
            <Search className="h-4 w-4 text-[#D6DCE2]" />
            <span>Web Search · {card.query}</span>
          </div>
          <span className="font-mono text-[11px] text-[#A8B0B8]">{card.source}</span>
        </div>
        <div className="annie-scroll max-h-[300px] divide-y divide-[#A8B0B8]/10 overflow-y-auto">
          {card.results.map((r) => {
            const href = safeHref(r.url);
            return (
              <div key={r.url} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-[#1A1C20]/60">
                <div className="min-w-0 flex-1">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-[#F4F6F8] hover:underline"
                    >
                      <span className="truncate">{r.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 text-[#A8B0B8]" />
                    </a>
                  ) : (
                    <span className="truncate text-[13.5px] font-bold text-[#F4F6F8]">{r.title}</span>
                  )}
                  <div className="text-[11px] font-semibold text-[#A8B0B8]">{r.domain}</div>
                  {r.snippet && <p className="mt-1 text-[12.5px] leading-relaxed text-[#D6DCE2]">{r.snippet}</p>}
                </div>
                {href && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onSendPrompt(`Browse ${href}`)}
                    className="shrink-0 rounded-lg border border-[#A8B0B8]/25 bg-[#0D0E11] px-2.5 py-1.5 text-[11.5px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8] disabled:opacity-40"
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

  if (card.type === "email_detail") {
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[#A8B0B8]/25 bg-[#121419]">
        <div className="border-b border-[#A8B0B8]/15 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Mail className="h-4 w-4 shrink-0 text-[#D6DCE2]" />
              <span className="truncate text-[13.5px] font-extrabold text-[#F4F6F8]">{card.subject}</span>
            </div>
            {card.date && <span className="shrink-0 text-[11.5px] text-[#A8B0B8]">{card.date}</span>}
          </div>
          <div className="mt-0.5 text-[12px] text-[#A8B0B8]">From: {card.from}</div>
        </div>
        <div className="annie-scroll max-h-[240px] overflow-y-auto px-4 py-3 text-[12.5px] leading-relaxed text-[#D6DCE2] whitespace-pre-wrap">
          {card.excerpt}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-[#A8B0B8]/15 bg-[#0D0E11]/60 px-4 py-2.5">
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
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#A8B0B8]/25 bg-[#16181E] px-2.5 py-1 text-[11.5px] font-bold text-[#F4F6F8] transition hover:border-[#F4F6F8]"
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
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#A8B0B8]/20 px-2.5 py-1 text-[11.5px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8] disabled:opacity-40"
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
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[#A8B0B8]/25 bg-[#121419]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#A8B0B8]/15 px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-[13.5px] font-extrabold text-[#F4F6F8]">{card.subject}</div>
            <div className="truncate text-[12px] text-[#A8B0B8]">To: {card.to}</div>
          </div>
          <div className="flex items-center gap-1.5">
            {approvalChoice === "approved" ? (
              <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 text-[12px] font-extrabold text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approved &amp; Sent
              </span>
            ) : approvalChoice === "declined" ? (
              <span className="inline-flex min-h-[36px] items-center rounded-lg border border-[#A8B0B8]/20 bg-[#0D0E11] px-3 text-[12px] font-bold text-[#A8B0B8]">
                Draft Discarded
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
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F4F6F8] px-3.5 py-1.5 text-[12px] font-extrabold text-[#0D0E11] transition hover:bg-white disabled:opacity-40"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve &amp; Send ({card.approvalId})
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setApprovalChoice("declined")}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-[#A8B0B8]/25 px-3 text-[12px] font-bold text-[#A8B0B8] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8] disabled:opacity-40"
                >
                  Discard
                </button>
              </>
            )}
          </div>
        </div>
        <div className="annie-scroll max-h-[220px] overflow-y-auto px-4 py-3 text-[13px] leading-relaxed text-[#D6DCE2] whitespace-pre-wrap">
          {card.body}
        </div>
      </div>
    );
  }

  if (card.type === "subscriptions") {
    const burnEntries = Object.entries(card.monthlyBurn);
    return (
      <div className="mt-3 overflow-hidden rounded-xl border border-[#A8B0B8]/25 bg-[#121419]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#A8B0B8]/15 px-4 py-3">
          <div className="text-[13.5px] font-extrabold text-[#F4F6F8]">Subscription &amp; Renewal Radar</div>
          {burnEntries.length > 0 && (
            <span className="rounded-md border border-[#A8B0B8]/25 bg-[#0D0E11] px-2.5 py-0.5 font-mono text-[11.5px] font-bold text-[#F4F6F8]">
              {burnEntries.map(([cur, amt]) => `${amt.toFixed(2)} ${cur}/mo`).join(" · ")}
            </span>
          )}
        </div>
        {card.items.length === 0 ? (
          <div className="px-4 py-3 text-[13px] text-[#A8B0B8]">No recurring subscriptions tracked yet.</div>
        ) : (
          <div className="annie-scroll max-h-[260px] divide-y divide-[#A8B0B8]/10 overflow-y-auto">
            {card.items.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-[13.5px] font-bold text-[#F4F6F8]">{s.vendor}</div>
                  <div className="text-[11.5px] text-[#A8B0B8]">
                    {s.cadence}
                    {s.nextRenewalAt ? ` · renews ${new Date(s.nextRenewalAt).toLocaleDateString()}` : ""}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[13px] font-extrabold text-[#F4F6F8]">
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
      <div className="mt-3 rounded-xl border border-[#A8B0B8]/22 bg-[#0D0E11] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-wider text-[#A8B0B8]">
            <ListChecks className="h-3.5 w-3.5 text-[#F4F6F8]" />
            <span>Autopilot · {card.kind.replace(/_/g, " ")}</span>
          </div>
          <span className="rounded-full border border-[#D6DCE2]/30 bg-[#1A1C20] px-2.5 py-0.5 text-[11px] font-bold text-[#F4F6F8]">
            {card.status}
          </span>
        </div>
        <div className="mt-2 text-[14.5px] font-bold text-[#F4F6F8]">{card.title}</div>
        {card.nextRunAt && (
          <div className="mt-1 text-[12px] text-[#A8B0B8]">
            Next trigger: {new Date(card.nextRunAt).toLocaleString()}
          </div>
        )}
        {card.webhookPath && (
          <div className="mt-1.5 truncate rounded-lg border border-[#A8B0B8]/18 bg-[#14161A] px-2.5 py-1 font-mono text-[11px] text-[#D6DCE2]">
            POST {card.webhookPath}
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {mapsHref && (
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F4F6F8] px-3 py-1.5 text-[12px] font-extrabold text-[#0D0E11] transition hover:bg-[#D6DCE2]"
            >
              <MapPin className="h-3.5 w-3.5" />
              Open Maps Directions
            </a>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => onSendPrompt("Show my automations")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#A8B0B8]/25 bg-[#1A1C20] px-3 py-1.5 text-[12px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8]/50 disabled:opacity-50"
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
    <div className="mt-3 space-y-2.5 rounded-xl border border-[#A8B0B8]/20 bg-[#0D0E11] p-4">
      {/* Tier 1: Critical Decisions */}
      {hasCritical && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2.5">
          <div className="text-[12.5px] font-bold text-amber-200">
            {card.pendingApprovalsCount} pending approval{card.pendingApprovalsCount === 1 ? "" : "s"} awaiting your decision
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onSendPrompt("/autopilot")}
            className="min-h-[32px] rounded-lg bg-[#F4F6F8] px-3 text-[11.5px] font-extrabold text-[#0D0E11] transition hover:bg-white disabled:opacity-40"
          >
            Review Now
          </button>
        </div>
      )}

      {/* Tier 2: Momentum & Prep */}
      <div className="grid grid-cols-2 gap-2.5">
        {showWeather && card.weather && (
          <div className="rounded-lg border border-[#A8B0B8]/15 bg-[#1A1C20]/70 p-3">
            <div className="flex items-center justify-between gap-1 text-[11.5px] font-bold text-[#A8B0B8]">
              <span className="flex items-center gap-1.5">
                <CloudSun className="h-3.5 w-3.5" />
                Weather
              </span>
              <button
                type="button"
                onClick={() => void sendDigestFeedback("weather", "mute")}
                className="text-[10.5px] text-[#A8B0B8]/80 hover:text-[#F4F6F8]"
                title="Show less weather in briefs"
              >
                Less
              </button>
            </div>
            <div className="mt-1 text-[17px] font-extrabold text-[#F4F6F8]">{card.weather.tempC}°C</div>
            <div className="text-[12px] text-[#D6DCE2]">
              {card.weather.rainProbability}% rain · {card.weather.summary}
            </div>
          </div>
        )}
        {showInbox && (
          <div className="rounded-lg border border-[#A8B0B8]/15 bg-[#1A1C20]/70 p-3">
            <div className="flex items-center justify-between gap-1 text-[11.5px] font-bold text-[#A8B0B8]">
              <span className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" />
                Inbox
              </span>
              <button
                type="button"
                onClick={() => void sendDigestFeedback("inbox", "snooze_2h")}
                className="text-[10.5px] text-[#A8B0B8]/80 hover:text-[#F4F6F8]"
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
              <div className="text-[17px] font-extrabold text-[#F4F6F8]">
                {card.unreadCount !== null ? `${card.unreadCount} unread` : "Not linked"}
              </div>
              <div className="text-[12px] text-[#D6DCE2]">Tap to check mail</div>
            </button>
          </div>
        )}
      </div>

      {showSchedule && (
        <div className="rounded-lg border border-[#A8B0B8]/15 bg-[#1A1C20]/50 p-3">
          <div className="flex items-center justify-between text-[11.5px] font-bold text-[#A8B0B8]">
            <span>Upcoming Schedule</span>
            <button
              type="button"
              onClick={() => void sendDigestFeedback("schedule", "snooze_2h")}
              className="text-[10.5px] hover:text-[#F4F6F8]"
            >
              Snooze 2h
            </button>
          </div>
          <div className="mt-1.5 space-y-1">
            {card.events.slice(0, 3).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between gap-2 text-[13px]">
                <span className="truncate font-bold text-[#F4F6F8]">{ev.title}</span>
                <span className="shrink-0 text-[12px] text-[#A8B0B8]">{ev.timeLabel}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tier 3: Ambient Radar (Collapsed by Default) */}
      {(showHoliday || showSpend) && (
        <div className="rounded-lg border border-[#A8B0B8]/12 bg-[#14161A]/70">
          <button
            type="button"
            onClick={() => setAmbientOpen((v) => !v)}
            aria-expanded={ambientOpen}
            className="flex w-full items-center justify-between px-3 py-2 text-[11.5px] font-bold text-[#A8B0B8] hover:text-[#F4F6F8]"
          >
            <span>Ambient Radar &amp; Digest Controls</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${ambientOpen ? "rotate-180" : ""}`} />
          </button>
          {ambientOpen && (
            <div className="space-y-2 border-t border-[#A8B0B8]/10 px-3 py-2.5 text-[12px] text-[#A8B0B8]">
              {showHoliday && card.holiday && (
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Next holiday: <strong className="text-[#D6DCE2]">{card.holiday.name}</strong> ({card.holiday.date})
                  </span>
                  <button
                    type="button"
                    onClick={() => void sendDigestFeedback("holiday", "mute")}
                    className="text-[11px] hover:text-[#F4F6F8]"
                  >
                    Less of this
                  </button>
                </div>
              )}
              {showSpend && (
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Month spend: <strong className="text-[#D6DCE2]">${card.monthlySpendUsd!.toFixed(2)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onSendPrompt("My expenses this month")}
                    className="text-[11px] font-bold text-[#D6DCE2] hover:text-[#F4F6F8]"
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
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-[#A8B0B8]">
          <span>Hidden:</span>
          {hiddenSections.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => void sendDigestFeedback(s, "unmute")}
              className="rounded-md border border-[#A8B0B8]/25 bg-[#14161A] px-2.5 py-1 text-[11px] font-semibold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8]"
            >
              Restore {s}
            </button>
          ))}
        </div>
      )}

      {digestFeedbackNote && (
        <div role="status" className="text-[11.5px] font-semibold text-[#D6DCE2]">
          {digestFeedbackNote}
        </div>
      )}
    </div>
  );
}
