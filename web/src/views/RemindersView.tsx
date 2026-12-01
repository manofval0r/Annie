import { motion } from "framer-motion";
import { Bell, CalendarPlus, Check, Download, Zap } from "lucide-react";
import { SpotlightCard } from "../components/SpotlightCard";

export interface ReminderItem {
  id: string;
  title: string;
  locationLabel?: string | null;
  eventAt: string;
  notifyAt: string;
  icsArtifactId?: string | null;
  status: string;
}

interface RemindersViewProps {
  reminders: ReminderItem[];
  remFilter: "upcoming" | "past" | "all";
  googleCalendarConnected: boolean;
  calendarFeedPath: string | null;
  onSetRemFilter: (filter: "upcoming" | "past" | "all") => void;
  onAskInChat: (draft: string) => void;
  onTick: () => void;
  onOpenMonthlyPlanner: () => void;
  onCancelReminder: (title: string) => void;
}

export default function RemindersView({
  reminders,
  remFilter,
  googleCalendarConnected,
  calendarFeedPath,
  onSetRemFilter,
  onAskInChat,
  onTick,
  onOpenMonthlyPlanner,
  onCancelReminder,
}: RemindersViewProps) {
  const nowMs = Date.now();
  const upcomingRems = reminders
    .filter((r) => r.status === "scheduled" && Date.parse(r.eventAt) >= nowMs - 3600_000)
    .sort((a, b) => Date.parse(a.eventAt) - Date.parse(b.eventAt));
  const pastRems = reminders
    .filter((r) => r.status !== "scheduled" || Date.parse(r.eventAt) < nowMs - 3600_000)
    .sort((a, b) => Date.parse(b.eventAt) - Date.parse(a.eventAt));
  const nextUp = upcomingRems[0];
  const shown =
    remFilter === "upcoming" ? upcomingRems : remFilter === "past" ? pastRems : [...upcomingRems, ...pastRems];

  return (
    <motion.div
      key="reminders"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="mx-auto w-full max-w-4xl px-4 pb-28 pt-8"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#F4F6F8]">Reminders &amp; Schedule</h1>
          <p className="mt-1 text-[14px] text-[#A8B0B8]">
            Proactive T-30m weather and OSRM commute checks, synced with Google Calendar.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onAskInChat("Remind me to ")}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#A8B0B8]/30 bg-[#1A1C20] px-4 text-[13px] font-bold text-[#F4F6F8] transition hover:border-[#F4F6F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8]"
          >
            <CalendarPlus className="h-4 w-4" />
            New Reminder
          </button>
          {!googleCalendarConnected && calendarFeedPath && (
            <a
              href={calendarFeedPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#A8B0B8]/25 px-4 text-[13px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8]"
            >
              <Download className="h-4 w-4" />
              .ics Feed
            </a>
          )}
          <button
            type="button"
            onClick={onTick}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#F4F6F8] px-5 text-[13px] font-extrabold text-[#0D0E11] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8]"
          >
            <Zap className="h-3.5 w-3.5" />
            Run T-30m Check
          </button>
        </div>
      </div>

      {/* Overview Telemetry Strip */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SpotlightCard className="p-4">
          <div className="text-[11.5px] font-extrabold uppercase tracking-wider text-[#A8B0B8]">Upcoming</div>
          <div className="mt-1 text-2xl font-extrabold text-[#F4F6F8]">{upcomingRems.length}</div>
          <div className="mt-0.5 text-[12px] text-[#A8B0B8]">Armed for T-30m check</div>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <div className="text-[11.5px] font-extrabold uppercase tracking-wider text-[#A8B0B8]">Next Up</div>
          <div className="mt-1 truncate text-[15px] font-extrabold text-[#F4F6F8]">
            {nextUp ? nextUp.title : "Clear schedule"}
          </div>
          <div className="mt-0.5 text-[12px] text-[#A8B0B8]">
            {nextUp
              ? new Date(nextUp.eventAt).toLocaleString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })
              : "Nothing due soon"}
          </div>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <div className="text-[11.5px] font-extrabold uppercase tracking-wider text-[#A8B0B8]">Calendar Sync</div>
          <div className="mt-1 flex items-center gap-1.5 text-[15px] font-extrabold text-[#F4F6F8]">
            {googleCalendarConnected ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                <span>Google Calendar</span>
              </>
            ) : (
              <span>Local + .ics Export</span>
            )}
          </div>
          <div className="mt-0.5 text-[12px] text-[#A8B0B8]">
            {googleCalendarConnected ? "Two-way synced" : "Connect Google in Integrations"}
          </div>
        </SpotlightCard>
      </div>

      {/* Filter Bar */}
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#A8B0B8]/15 pb-3">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Reminder filters">
          {(
            [
              ["upcoming", `Upcoming (${upcomingRems.length})`],
              ["past", `Past & Cancelled (${pastRems.length})`],
              ["all", `All (${reminders.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={remFilter === key}
              onClick={() => onSetRemFilter(key)}
              className={`min-h-[32px] rounded-lg px-3 text-[12px] font-bold transition ${
                remFilter === key
                  ? "bg-[#F4F6F8] text-[#0D0E11]"
                  : "text-[#A8B0B8] hover:bg-[#1A1C20] hover:text-[#F4F6F8]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onOpenMonthlyPlanner}
          className="text-[12px] font-bold text-[#D6DCE2] transition hover:text-[#F4F6F8] hover:underline"
        >
          Open Monthly Planner →
        </button>
      </div>

      {shown.length === 0 ? (
        <SpotlightCard className="p-8 text-center">
          <Bell className="mx-auto h-7 w-7 text-[#A8B0B8]/60" />
          <div className="mt-3 text-[15px] font-extrabold text-[#F4F6F8]">
            {remFilter === "upcoming" ? "No upcoming reminders" : "No reminders in this view"}
          </div>
          <p className="mx-auto mt-1 max-w-sm text-[13px] text-[#A8B0B8]">
            Ask Annie in Chat (or Telegram / Discord) to schedule an event and she&apos;ll sync it and check weather + walking ETA 30 minutes prior.
          </p>
          <button
            type="button"
            onClick={() => onAskInChat("Remind me to ")}
            className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#F4F6F8] px-4 text-[12.5px] font-extrabold text-[#0D0E11]"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Schedule in Chat
          </button>
        </SpotlightCard>
      ) : (
        <div className="flex flex-col gap-2.5">
          {shown.map((r) => {
            const d = new Date(r.eventAt);
            const validDate = Number.isFinite(d.getTime());
            const monthStr = validDate ? d.toLocaleString("en-US", { month: "short" }).toUpperCase() : "---";
            const dayNum = validDate ? d.getDate() : "--";
            const timeStr = validDate
              ? d.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })
              : r.eventAt;
            const isCancelled = r.status === "cancelled";
            const isNotified = r.status === "notified";

            return (
              <SpotlightCard
                key={r.id}
                className={`flex flex-wrap items-center justify-between gap-4 p-4 ${isCancelled ? "opacity-55" : ""}`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-[#A8B0B8]/20 bg-[#0D0E11]">
                    <span className="text-[10px] font-extrabold tracking-wider text-[#A8B0B8]">{monthStr}</span>
                    <span className="text-[17px] font-extrabold leading-tight text-[#F4F6F8]">{dayNum}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`truncate text-[15px] font-extrabold text-[#F4F6F8] ${
                          isCancelled ? "line-through" : ""
                        }`}
                      >
                        {r.title}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider ${
                          isCancelled
                            ? "bg-[#262932] text-[#A8B0B8]"
                            : isNotified
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "border border-[#A8B0B8]/25 bg-[#0D0E11] text-[#D6DCE2]"
                        }`}
                      >
                        {isCancelled ? "Cancelled" : isNotified ? "Checked" : "T-30m Armed"}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-[#A8B0B8]">
                      <span className="font-semibold text-[#D6DCE2]">{timeStr}</span>
                      {googleCalendarConnected && <span>· Synced to Google Calendar</span>}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isCancelled && (
                    <>
                      <button
                        type="button"
                        onClick={() => onAskInChat(`Reschedule "${r.title}" to `)}
                        className="min-h-[34px] rounded-lg border border-[#A8B0B8]/25 bg-[#0D0E11] px-3 text-[12px] font-bold text-[#D6DCE2] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8]"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => onCancelReminder(r.title)}
                        className="min-h-[34px] rounded-lg border border-[#A8B0B8]/20 px-3 text-[12px] font-bold text-[#A8B0B8] transition hover:border-[#F4F6F8] hover:text-[#F4F6F8]"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                  {!googleCalendarConnected && r.icsArtifactId && (
                    <a
                      href={`/artifacts/${encodeURIComponent(r.icsArtifactId)}`}
                      download
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#A8B0B8]/25 px-3 text-[12px] font-bold text-[#F4F6F8] hover:border-[#F4F6F8]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      .ics
                    </a>
                  )}
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
