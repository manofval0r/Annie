import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, CalendarPlus, ChevronDown, CloudSun, Mail, MapPin, Newspaper, PlugZap } from "lucide-react";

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
    }
  | {
      type: "news_prefs";
      options: Array<{ label: string; prompt: string }>;
    };

interface ChatCardProps {
  card: UiCard;
  onAskDraft: (draft: string) => void;
  onSendPrompt: (prompt: string) => void;
}

export function ChatInlineCard({ card, onAskDraft, onSendPrompt }: ChatCardProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (card.type === "connect") {
    return (
      <div className="mt-3 rounded-xl border border-[#D6DCE2]/25 bg-[#0D0E11] p-4">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#F4F6F8] text-[#0D0E11]">
            <PlugZap className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-extrabold text-[#F4F6F8]">{card.title}</div>
            <p className="mt-1 text-[13px] leading-snug text-[#A8B0B8]">{card.description}</p>
            <a
              href={card.actionUrl}
              className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#F4F6F8] px-5 text-[13px] font-bold text-[#0D0E11] transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8]"
            >
              {card.ctaLabel}
            </a>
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
          <div className="divide-y divide-[#A8B0B8]/10">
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
          <div className="max-h-[300px] divide-y divide-[#A8B0B8]/10 overflow-y-auto">
            {card.items.map((item) => {
              const open = expandedId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setExpandedId(open ? null : item.id)}
                  className="block w-full px-4 py-3 text-left transition hover:bg-[#1A1C20]/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#F4F6F8]"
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
                      </motion.div>
                    )}
                  </AnimatePresence>
                </button>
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

  // Daily briefing card
  return (
    <div className="mt-3 space-y-2.5 rounded-xl border border-[#A8B0B8]/20 bg-[#0D0E11] p-4">
      <div className="grid grid-cols-2 gap-2.5">
        {card.weather && (
          <div className="rounded-lg border border-[#A8B0B8]/15 bg-[#1A1C20]/70 p-3">
            <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#A8B0B8]">
              <CloudSun className="h-3.5 w-3.5" />
              Weather
            </div>
            <div className="mt-1 text-[17px] font-extrabold text-[#F4F6F8]">{card.weather.tempC}°C</div>
            <div className="text-[12px] text-[#D6DCE2]">
              {card.weather.rainProbability}% rain · {card.weather.summary}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => onSendPrompt("Check my unread emails")}
          className="rounded-lg border border-[#A8B0B8]/15 bg-[#1A1C20]/70 p-3 text-left transition hover:border-[#D6DCE2]/40"
        >
          <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#A8B0B8]">
            <Mail className="h-3.5 w-3.5" />
            Inbox
          </div>
          <div className="mt-1 text-[17px] font-extrabold text-[#F4F6F8]">
            {card.unreadCount !== null ? `${card.unreadCount} unread` : "Not linked"}
          </div>
          <div className="text-[12px] text-[#D6DCE2]">Tap to check mail</div>
        </button>
      </div>
      {card.events.length > 0 && (
        <div className="rounded-lg border border-[#A8B0B8]/15 bg-[#1A1C20]/50 p-3">
          <div className="text-[11.5px] font-bold text-[#A8B0B8]">Upcoming Schedule</div>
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
      {card.holiday && (
        <div className="text-[12px] text-[#A8B0B8]">
          Next public holiday: <strong className="text-[#D6DCE2]">{card.holiday.name}</strong> ({card.holiday.date})
        </div>
      )}
    </div>
  );
}
