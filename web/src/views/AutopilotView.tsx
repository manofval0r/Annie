import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Bell,
  CalendarHeart,
  Check,
  CreditCard,
  Navigation,
  Radar,
  Repeat,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Webhook,
} from "lucide-react";
import { act, actMain, Group, Job } from "../components/Jobs";
import { MoneyPanel } from "../components/MoneyPanel";
import { PixelAnnie } from "../components/PixelAnnie";

export interface ReminderItem {
  id: string;
  title: string;
  locationLabel?: string | null;
  eventAt: string;
  notifyAt: string;
  icsArtifactId?: string | null;
  status: string;
}

export interface AutopilotAutomation {
  id: string;
  kind:
    | "commute"
    | "cron_routine"
    | "holiday_greeting"
    | "scheduled_message"
    | "condition_watch"
    | "agent_task"
    | "webhook_routine";
  title: string;
  timezone: string;
  trigger: {
    type: string;
    everyMinutes?: number;
    expr?: string;
    countryCode?: string;
    runAt?: string;
    skipHolidaysCountry?: string;
  };
  preAlerts: Array<{ offsetMinutes: number; channels: string[]; message: string }>;
  action: {
    type: string;
    destination?: string;
    mapsUrl?: string;
    channel?: string;
    target?: string;
    channels?: string[];
  };
  status: "active" | "paused" | "completed";
  approvalRequired: boolean;
  webhookToken?: string | null;
  nextRunAt: string | null;
  lastRunAt?: string | null;
  lastResult?: string | null;
}

export interface AutopilotWatcher {
  id: string;
  url: string;
  label: string;
  status: string;
  lastSnippet?: string | null;
  lastCheckedAt?: string | null;
  changeCount?: number;
}

export interface AutopilotSubscription {
  id: string;
  vendor: string;
  amount: number;
  currency: string;
  cadence: string;
  nextRenewalAt?: string | null;
}

export interface AutopilotApproval {
  id: string;
  summary: string;
  actionType?: string;
  status: string;
  createdAt?: string;
}

export interface AutopilotPeerProposal {
  id: string;
  role: "host" | "guest";
  counterpartyName: string;
  title: string;
  slotStart: string;
  slotEnd: string;
  venue?: string | null;
  ticketsCount: number;
  externalHoldId?: string | null;
  hostStatus: "pending" | "approved" | "declined";
  guestStatus: "pending" | "approved" | "declined";
  state: "negotiating" | "waiting_for_authorization" | "confirmed" | "declined";
  calendarCommitted?: number;
}

type AutopilotFilter = "all" | "automations" | "reminders" | "watchers" | "approvals" | "renewals";

interface AutopilotViewProps {
  automations: AutopilotAutomation[];
  reminders: ReminderItem[];
  watchers: AutopilotWatcher[];
  subscriptions: AutopilotSubscription[];
  pendingApprovals: AutopilotApproval[];
  peerProposals: AutopilotPeerProposal[];
  googleCalendarConnected: boolean;
  calendarFeedPath: string | null;
  onAskInChat: (draft: string) => void;
  onToggleAutomation: (id: string) => Promise<void>;
  onRunAutomation: (id: string) => Promise<void>;
  onDeleteAutomation: (id: string) => Promise<void>;
  onRespondPeerProposal: (id: string, decision: "approved" | "declined") => Promise<void>;
  onTick: () => void;
  onOpenMonthlyPlanner: () => void;
  onCancelReminder: (title: string) => void;
  onApproveAction: (id: string, approve: boolean) => void;
  /** The few things she did that are worth telling. */
  done: Array<{ id: string; title: string; when: string; blocked: boolean; steps: string[] }>;
}

function safeHref(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function formatTriggerBadge(a: AutopilotAutomation): string {
  if (a.trigger.type === "interval" && a.trigger.everyMinutes) {
    const mins = a.trigger.everyMinutes;
    if (mins % 1440 === 0) return `Every ${mins / 1440}d`;
    if (mins % 60 === 0) return `Every ${mins / 60}h`;
    return `Every ${mins}m`;
  }
  if (a.trigger.type === "cron" && a.trigger.expr) {
    const [m, h, , , days] = a.trigger.expr.split(" ");
    if (!/^\d+$/.test(m ?? "") || !/^\d+$/.test(h ?? "")) return "Repeats";
    const at = new Date(2000, 0, 1, Number(h), Number(m)).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    return `${days === "1-5" ? "Weekdays" : days === "*" ? "Daily" : "Weekly"} at ${at}`;
  }
  if (a.trigger.type === "holiday") return `Public Holidays · ${a.trigger.countryCode || "NG"}`;
  if (a.trigger.type === "webhook") return "Inbound Webhook";
  return "One-time";
}

function formatRelative(iso?: string | null): string {
  if (!iso) return "Event-driven";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "Scheduled";
  const diffMin = Math.round((ms - Date.now()) / 60_000);
  if (diffMin < 0) return "Due now";
  if (diffMin < 60) return `In ${diffMin}m`;
  if (diffMin < 1440) return `In ${Math.round(diffMin / 60)}h`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function automationMeta(kind: AutopilotAutomation["kind"]) {
  switch (kind) {
    case "commute":
      return { Icon: Navigation, label: "Commute & Maps" };
    case "holiday_greeting":
      return { Icon: CalendarHeart, label: "Holiday Routine" };
    case "scheduled_message":
      return { Icon: Send, label: "Scheduled Message" };
    case "condition_watch":
      return { Icon: Activity, label: "Condition Watch" };
    case "agent_task":
      return { Icon: Sparkles, label: "Agent Routine" };
    case "webhook_routine":
      return { Icon: Webhook, label: "Webhook Trigger" };
    default:
      return { Icon: Repeat, label: "Cron Routine" };
  }
}

export default function AutopilotView({
  automations,
  reminders,
  watchers,
  subscriptions,
  pendingApprovals,
  peerProposals,
  googleCalendarConnected,
  calendarFeedPath,
  onAskInChat,
  onToggleAutomation,
  onRunAutomation,
  onDeleteAutomation,
  onRespondPeerProposal,
  onTick,
  onOpenMonthlyPlanner,
  onCancelReminder,
  onApproveAction,
  done,
}: AutopilotViewProps) {
  const [filter, setFilter] = useState<AutopilotFilter>("all");
  const [page, setPage] = useState<"running" | "money">("running");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const nowMs = Date.now();
  const upcomingRems = reminders
    .filter((r) => r.status === "scheduled" && Date.parse(r.eventAt) >= nowMs - 3600_000)
    .sort((a, b) => Date.parse(a.eventAt) - Date.parse(b.eventAt));

  // Pills only for groups that have something in them.
  const tabs = ([
    ["automations", "Repeating", automations.length],
    ["reminders", "Coming up", upcomingRems.length],
    ["watchers", "Watching", watchers.length],
    ["approvals", "Needs you", pendingApprovals.length + peerProposals.length],
    ["renewals", "Renewals", subscriptions.length],
  ] as Array<[AutopilotFilter, string, number]>).filter(([, , n]) => n > 0);
  const total = tabs.reduce((sum, [, , n]) => sum + n, 0);



  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const copyWebhook = (id: string, token: string) => {
    const full = `${window.location.origin}/api/hooks/${token}`;
    void navigator.clipboard?.writeText(full);
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  };

  return (
    <motion.div
      key="autopilot"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="mx-auto w-full max-w-[680px] px-4 pb-28 pt-6 sm:px-6"
    >
      <h1 className="sr-only">Activity</h1>
      <div role="tablist" aria-label="Activity" className="mx-auto mb-5 flex max-w-[420px] gap-1 rounded-full bg-[var(--a-card)] p-1">
        {(["running", "money"] as const).map((p) => (
          <button key={p} type="button" role="tab" aria-selected={page === p} onClick={() => setPage(p)}
            className={`min-h-[40px] flex-1 rounded-full text-[13px] font-extrabold ${page === p ? "bg-[var(--a-ink)] text-[var(--a-bg)]" : "text-[var(--a-mute)]"}`}>
            {p === "running" ? "Running" : "Money"}
          </button>
        ))}
      </div>
      {page === "money" ? <MoneyPanel subscriptions={subscriptions} onAskInChat={onAskInChat} /> : (
        <div className="space-y-6">
          {tabs.length > 1 && (
            <div className="no-scrollbar flex justify-start gap-1 overflow-x-auto sm:justify-center [&>*]:shrink-0" role="group" aria-label="Show">
              {([["all", "All", total], ...tabs] as Array<[AutopilotFilter, string, number]>).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
                  className={`min-h-[40px] rounded-full px-4 text-[13px] font-extrabold ${filter === key ? "bg-[var(--a-card)] text-[var(--a-ink)]" : "text-[var(--a-mute)]"}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {total === 0 && (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <PixelAnnie scale={2} />
              <p className="text-[15px] font-extrabold text-[var(--a-ink)]">Nothing running yet</p>
              <p className="max-w-xs text-[13px] text-[var(--a-mute)]">Ask me to remind you, repeat something or watch a page, and it shows up here.</p>
              <button type="button" className={`${actMain} flex-none px-6`} onClick={() => onAskInChat("Remind me to ")}>Set a reminder</button>
            </div>
          )}
          {/* What's running, grouped; each job opens for its buttons */}
          <div className="space-y-6">
            {(filter === "all" || filter === "approvals") && (pendingApprovals.length > 0 || peerProposals.length > 0) && (
              <Group name="Needs you">
                {pendingApprovals.map((ap) => (
                  <Job key={ap.id} open icon={<ShieldCheck />} title={ap.summary} sub="Waiting for your answer">
                    <button type="button" className={actMain} onClick={() => onApproveAction(ap.id, true)}>Approve</button>
                    <button type="button" className={act} onClick={() => onApproveAction(ap.id, false)}>Decline</button>
                  </Job>
                ))}
                {peerProposals.map((p) => {
                  const mine = p.role === "host" ? p.hostStatus : p.guestStatus;
                  const theirs = p.role === "host" ? p.guestStatus : p.hostStatus;
                  const canRespond = p.state === "waiting_for_authorization" && mine === "pending";
                  return (
                    <Job key={p.id} open={canRespond} icon={<Users />} title={p.title}
                      sub={<>With {p.counterpartyName}{p.venue ? ` · ${p.venue}` : ""} · {new Date(p.slotStart).toLocaleString()} · you: {mine}, them: {theirs}{p.externalHoldId ? ` · hold ${p.externalHoldId}` : ""}</>}
                      fact={p.ticketsCount ? `${p.ticketsCount} tickets` : undefined}>
                      {canRespond && <>
                        <button type="button" className={actMain} disabled={busyId === p.id} onClick={() => void runAction(p.id, () => onRespondPeerProposal(p.id, "approved"))}>Confirm &amp; add to calendar</button>
                        <button type="button" className={act} disabled={busyId === p.id} onClick={() => void runAction(p.id, () => onRespondPeerProposal(p.id, "declined"))}>Decline</button>
                      </>}
                    </Job>
                  );
                })}
              </Group>
            )}
            {(filter === "all" || filter === "reminders") && upcomingRems.length > 0 && (
              <Group name="Coming up">
                {upcomingRems.map((rem) => (
                  <Job key={rem.id} icon={<Bell />} title={rem.title} sub={`${new Date(rem.eventAt).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}${rem.locationLabel ? ` · ${rem.locationLabel}` : ""}`}
                    fact={new Date(rem.eventAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}>
                    {rem.icsArtifactId && <a className={act} href={`/artifacts/${rem.icsArtifactId}.ics`}>Add to calendar</a>}
                    <button type="button" className={act} onClick={() => onCancelReminder(rem.title)}>Cancel</button>
                  </Job>
                ))}
              </Group>
            )}
            {(filter === "all" || filter === "watchers") && watchers.length > 0 && (
              <Group name="Watching">
                {watchers.map((w) => {
                  const href = safeHref(w.url);
                  return (
                    <Job key={w.id} icon={<Radar />} title={w.label} sub={w.lastSnippet || (w.lastCheckedAt ? `Checked ${new Date(w.lastCheckedAt).toLocaleString()}` : "Not checked yet")}>
                      <button type="button" className={act} onClick={() => onAskInChat(`Check on ${w.url}`)}>Check now</button>
                      {href && <a className={act} href={href} target="_blank" rel="noopener noreferrer">Open page</a>}
                    </Job>
                  );
                })}
              </Group>
            )}
            {(filter === "all" || filter === "automations") && automations.length > 0 && (
              <Group name="On repeat">
                {automations.map((auto) => {
                  const { Icon } = automationMeta(auto.kind);
                  const maps = safeHref(auto.action.mapsUrl);
                  const paused = auto.status === "paused";
                  const busy = busyId === auto.id;
                  return (
                    <Job key={auto.id} icon={<Icon />} title={auto.title}
                      sub={<>{formatTriggerBadge(auto)}{auto.approvalRequired ? " · asks first" : ""}{auto.preAlerts.length > 0 ? ` · ${auto.preAlerts[0].offsetMinutes}m heads-up` : ""}{auto.lastResult ? ` · ${auto.lastResult}` : ""}</>}
                      fact={paused ? "Paused" : auto.status === "completed" ? "Done" : formatRelative(auto.nextRunAt)}>
                      <button type="button" className={act} disabled={busy} onClick={() => void runAction(auto.id, () => onRunAutomation(auto.id))}>Run now</button>
                      <button type="button" className={act} disabled={busy} onClick={() => void runAction(auto.id, () => onToggleAutomation(auto.id))}>{paused ? "Resume" : "Pause"}</button>
                      {maps && <a className={act} href={maps} target="_blank" rel="noopener noreferrer">Open Maps</a>}
                      {auto.webhookToken && <button type="button" className={act} onClick={() => copyWebhook(auto.id, auto.webhookToken!)}>{copiedId === auto.id ? "Copied URL" : "Copy webhook"}</button>}
                      <button type="button" className={act} disabled={busy} onClick={() => void runAction(auto.id, () => onDeleteAutomation(auto.id))}>Delete</button>
                    </Job>
                  );
                })}
              </Group>
            )}
            {filter === "renewals" && subscriptions.length > 0 && (
              <Group name="Renewals">
                {subscriptions.map((sub) => (
                  <Job key={sub.id} icon={<CreditCard />} title={sub.vendor} sub={sub.nextRenewalAt ? `Renews ${new Date(sub.nextRenewalAt).toLocaleDateString()}` : "Renewal date pending"} fact={`${sub.amount} ${sub.currency}`} />
                ))}
              </Group>
            )}
          </div>
          {filter === "all" && done.length > 0 && (
            <Group name="Done lately">
              {done.map((run) => (
                <Job key={run.id} icon={run.blocked ? <ShieldCheck /> : <Check />} title={run.title} sub={run.blocked ? "I blocked a step here" : run.when}>
                  <ol className="w-full space-y-1 px-1 text-[12px] text-[var(--a-mute)]">
                    {run.steps.map((step, i) => <li key={i}>{step}</li>)}
                  </ol>
                </Job>
              ))}
            </Group>
          )}
        </div>
      )}
    </motion.div>
  );
}
