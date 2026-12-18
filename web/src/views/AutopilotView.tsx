import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import {
  Activity,
  Bell,
  CalendarHeart,
  CalendarPlus,
  Camera,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  History,
  Moon,
  Navigation,
  Pause,
  Play,
  Radar,
  RefreshCw,
  Repeat,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Webhook,
  X,
  Zap,
} from "lucide-react";
import { SpotlightCard } from "../components/SpotlightCard";
import { act, actMain, Group, Job } from "../components/Jobs";
import { MoneyPanel } from "../components/MoneyPanel";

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
  if (a.trigger.type === "cron" && a.trigger.expr) return `Cron · ${a.trigger.expr}`;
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
}: AutopilotViewProps) {
  const [filter, setFilter] = useState<AutopilotFilter>("all");
  const [quickDraft, setQuickDraft] = useState("");
  const [page, setPage] = useState<"running" | "money">("running");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [peerDrawerOpen, setPeerDrawerOpen] = useState(false);
  const [peerProfile, setPeerProfile] = useState<{ handle: string; secret: string; endpoint: string; inviteUrl?: string } | null>(null);
  const [peerContacts, setPeerContacts] = useState<Array<{ id: string; friendName: string; peerHandle: string }>>([]);
  const [peerHistory, setPeerHistory] = useState<
    Array<{
      id: string;
      friendName: string;
      peerHandle: string;
      status: string;
      interactionsCount: number;
      lastInteractedAt: string;
    }>
  >([]);
  const [friendName, setFriendName] = useState("");
  const [peerHandle, setPeerHandle] = useState("");
  const [peerEndpoint, setPeerEndpoint] = useState("");
  const [sharedSecret, setSharedSecret] = useState("");
  const [peerMsg, setPeerMsg] = useState<string | null>(null);
  const [scanningQr, setScanningQr] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const [quietEnabled, setQuietEnabled] = useState(false);

  useEffect(() => {
    fetch("/api/preferences/quiet-hours")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { quietEnabled?: boolean } | null) => {
        if (d && typeof d.quietEnabled === "boolean") setQuietEnabled(d.quietEnabled);
      })
      .catch(() => {});
  }, []);

  const toggleQuietHours = async () => {
    const next = !quietEnabled;
    setQuietEnabled(next);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos";
    await fetch("/api/preferences/quiet-hours", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timezone: tz, quietEnabled: next, quietStart: 22, quietEnd: 7 }),
    }).catch(() => {});
  };

  const canNativeScan =
    typeof window !== "undefined" &&
    "BarcodeDetector" in window &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const stopQrScanner = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setScanningQr(false);
  };

  useEffect(() => () => stopQrScanner(), []);

  const loadPeers = async () => {
    try {
      const res = await fetch("/api/peers");
      if (res.ok) {
        const data = (await res.json()) as {
          profile?: { handle: string; secret: string; endpoint: string; inviteUrl?: string };
          contacts?: Array<{ id: string; friendName: string; peerHandle: string }>;
          history?: Array<{
            id: string;
            friendName: string;
            peerHandle: string;
            status: string;
            interactionsCount: number;
            lastInteractedAt: string;
          }>;
        };
        if (data.profile) setPeerProfile(data.profile);
        setPeerContacts(data.contacts ?? []);
        setPeerHistory(data.history ?? []);
      }
    } catch {
      // ignore offline
    }
  };

  const pairFromInviteUrl = async (rawUrl: string) => {
    try {
      const u = new URL(rawUrl.trim());
      const h = u.searchParams.get("pair_h") || "";
      const e = u.searchParams.get("pair_e") || "";
      const s = u.searchParams.get("pair_s") || "";
      const n = u.searchParams.get("pair_n") || h || "Friend";
      if (!h || !e || !s) return false;
      const res = await fetch("/api/peers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendName: n, peerHandle: h, peerEndpoint: e, sharedSecret: s }),
      });
      if (res.ok) {
        setPeerMsg(`Auto-connected to ${n}'s Annie (${h}).`);
        await loadPeers();
        return true;
      }
    } catch {
      // ignore non-invite QR
    }
    return false;
  };

  const startQrScanner = async () => {
    if (!canNativeScan) {
      setPeerMsg("Camera QR scan is unsupported in this browser — scan with your phone camera instead.");
      return;
    }
    setPeerMsg(null);
    setScanningQr(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const DetectorCtor = (window as unknown as {
        BarcodeDetector: new (opts: { formats: string[] }) => { detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> };
      }).BarcodeDetector;
      const detector = new DetectorCtor({ formats: ["qr_code"] });
      scanTimerRef.current = window.setInterval(() => {
        if (!videoRef.current) return;
        void detector
          .detect(videoRef.current)
          .then(async (codes) => {
            const val = codes?.[0]?.rawValue;
            if (val && val.includes("pair_h=")) {
              stopQrScanner();
              const ok = await pairFromInviteUrl(val);
              if (!ok) setPeerMsg("Scanned QR was not a valid Annie Peer invite.");
            }
          })
          .catch(() => {});
      }, 450);
    } catch {
      stopQrScanner();
      setPeerMsg("Camera permission denied.");
    }
  };

  const handleShareInvite = async () => {
    const url = peerProfile?.inviteUrl;
    if (!url) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Pair with my Annie", text: "Tap to connect our Annies for dual-consent scheduling:", url });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
      }
    }
    void navigator.clipboard?.writeText(url);
    setCopiedId("my-peer");
    setTimeout(() => setCopiedId((c) => (c === "my-peer" ? null : c)), 1800);
  };

  const handleRotateSecret = async () => {
    const res = await fetch("/api/peers/rotate", { method: "POST" });
    if (res.ok) {
      setPeerMsg("Rotated peer secret. Share your new QR/invite link.");
      await loadPeers();
    }
  };

  const handleDisconnectPeer = async (id: string) => {
    const res = await fetch(`/api/peers/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setPeerMsg("Disconnected peer agent.");
      await loadPeers();
    }
  };

  const handlePairFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setPeerMsg(null);
    const res = await fetch("/api/peers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ friendName, peerHandle, peerEndpoint, sharedSecret }),
    });
    if (res.ok) {
      setFriendName("");
      setPeerHandle("");
      setPeerEndpoint("");
      setSharedSecret("");
      setPeerMsg("Paired friend's Annie.");
      await loadPeers();
    } else {
      const err = (await res.json().catch(() => null)) as { error?: string } | null;
      setPeerMsg(err?.error || "Could not pair friend's Annie.");
    }
  };

  const nowMs = Date.now();
  const upcomingRems = reminders
    .filter((r) => r.status === "scheduled" && Date.parse(r.eventAt) >= nowMs - 3600_000)
    .sort((a, b) => Date.parse(a.eventAt) - Date.parse(b.eventAt));

  const activeAutoCount = automations.filter((a) => a.status === "active").length;
  const activePeerCount = peerProposals.filter((p) => p.state === "waiting_for_authorization").length;
  const totalSystems = activeAutoCount + upcomingRems.length + watchers.length + subscriptions.length + pendingApprovals.length + activePeerCount;

  const nextTimestamps = [
    ...automations.filter((a) => a.status === "active" && a.nextRunAt).map((a) => ({ title: a.title, iso: a.nextRunAt! })),
    ...upcomingRems.map((r) => ({ title: r.title, iso: r.notifyAt })),
  ].sort((a, b) => Date.parse(a.iso) - Date.parse(b.iso));
  const nextUp = nextTimestamps[0];

  const tabs: Array<{ key: AutopilotFilter; label: string; count: number }> = [
    { key: "all", label: "All", count: totalSystems },
    { key: "automations", label: "Automations", count: automations.length },
    { key: "reminders", label: "Reminders", count: upcomingRems.length },
    { key: "watchers", label: "Watchers", count: watchers.length },
    { key: "approvals", label: "Approvals & A2A", count: pendingApprovals.length + peerProposals.length },
    { key: "renewals", label: "Renewals", count: subscriptions.length },
  ];

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickDraft.trim();
    if (!trimmed) return;
    setQuickDraft("");
    onAskInChat(trimmed);
  };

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
      className="mx-auto w-full max-w-[720px] px-4 pb-28 pt-7 sm:px-6 lg:px-10"
    >
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--a-mute)]/12 pb-5">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--a-mute)]">Control Plane</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-[var(--a-ink)] sm:text-[26px]">Autopilot</h1>
          <p className="mt-1 text-[13.5px] text-[var(--a-mute)]">
            Running routines, commute deep-links, site watchers, approvals, and renewals in one live grid.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleQuietHours()}
            aria-pressed={quietEnabled}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[12.5px] font-bold transition active:scale-[0.98] ${
              quietEnabled
                ? "border-[var(--a-ink)] bg-[var(--a-inv)] text-[var(--a-on)]"
                : "border-[var(--a-mute)]/25 bg-[var(--a-card)] text-[var(--a-ink)] hover:border-[var(--a-ink)]/50"
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            {quietEnabled ? "Quiet 22–07 On" : "Quiet Hours"}
          </button>
          <button
            type="button"
            onClick={onOpenMonthlyPlanner}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--a-mute)]/18 bg-[var(--a-bar)] px-3 py-2 text-[12.5px] font-semibold text-[var(--a-ink)] transition hover:border-[var(--a-ink)]/45 hover:text-[var(--a-ink)] active:scale-[0.98]"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Planner
          </button>
          <button
            type="button"
            onClick={onTick}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--a-mute)]/18 bg-[var(--a-bar)] px-3 py-2 text-[12.5px] font-semibold text-[var(--a-ink)] transition hover:border-[var(--a-ink)]/45 hover:text-[var(--a-ink)] active:scale-[0.98]"
          >
            <Zap className="h-3.5 w-3.5" />
            Run Check
          </button>
          {calendarFeedPath && (
            <a
              href={calendarFeedPath}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--a-mute)]/18 bg-[var(--a-bar)] px-3 py-2 text-[12.5px] font-semibold text-[var(--a-ink)] transition hover:border-[var(--a-ink)]/45 hover:text-[var(--a-ink)] active:scale-[0.98]"
            >
              <Download className="h-3.5 w-3.5" />
              .ics
            </a>
          )}
        </div>
      </div>

      <div role="tablist" aria-label="Autopilot" className="mx-auto mb-5 flex max-w-[420px] gap-1 rounded-full bg-[var(--a-card)] p-1">
        {(["running", "money"] as const).map((p) => (
          <button key={p} type="button" role="tab" aria-selected={page === p} onClick={() => setPage(p)}
            className={`min-h-[40px] flex-1 rounded-full text-[13px] font-extrabold ${page === p ? "bg-[var(--a-ink)] text-[var(--a-bg)]" : "text-[var(--a-mute)]"}`}>
            {p === "running" ? "Running" : "Money"}
          </button>
        ))}
      </div>
      {page === "money" && <MoneyPanel subscriptions={subscriptions} onAskInChat={onAskInChat} />}
      <div className={page === "money" ? "hidden" : "flex flex-col gap-6"}>
        {/* Left Main Canvas */}
        <div className="min-w-0 space-y-6">
          {/* Integrated Natural-Language Quick-Add Bar */}
          <form
            onSubmit={handleQuickSubmit}
            className="flex flex-col gap-2 rounded-2xl border border-[var(--a-mute)]/22 bg-[var(--a-bar)] p-1.5 transition focus-within:border-[var(--a-ink)]/50 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              value={quickDraft}
              onChange={(e) => setQuickDraft(e.target.value)}
              placeholder='Automate anything (e.g. "Every 3 days go to NUTM + Maps + 5m heads-up")'
              aria-label="Create a new automation in plain English"
              className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3.5 py-2 text-[13.5px] text-[var(--a-ink)] placeholder-[var(--a-mute)]/70 outline-none"
            />
            <button
              type="submit"
              className="min-h-[44px] shrink-0 rounded-xl bg-[var(--a-inv)] px-5 py-2 text-[13px] font-extrabold text-[var(--a-on)] transition hover:bg-[var(--a-ink)] active:scale-[0.98]"
            >
              Create in Chat
            </button>
          </form>

          {/* Filter Ribbon */}
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter autopilot systems">
            {tabs.map((t) => {
              const active = filter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(t.key)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-bold transition ${
                    active
                      ? "border-[var(--a-ink)] bg-[var(--a-inv)] text-[var(--a-on)]"
                      : "border-[var(--a-mute)]/20 bg-[var(--a-bar)] text-[var(--a-ink)] hover:border-[var(--a-ink)]/45"
                  }`}
                >
                  <span>{t.label}</span>
                  <span className={`tabular-nums text-[11px] ${active ? "text-[var(--a-on)]/75" : "text-[var(--a-mute)]"}`}>{t.count}</span>
                </button>
              );
            })}
          </div>

          {/* Empty Filter State */}
          {(totalSystems > 0 || automations.length > 0) &&
            filter !== "all" &&
            (tabs.find((t) => t.key === filter)?.count ?? 0) === 0 && (
              <div className="rounded-2xl border border-[var(--a-mute)]/16 bg-[var(--a-bar)] px-5 py-8 text-center text-[13px] text-[var(--a-mute)]">
                No items in <strong className="text-[var(--a-ink)]">{tabs.find((t) => t.key === filter)?.label}</strong> yet.
              </div>
            )}

          {/* Empty State */}
          {totalSystems === 0 && automations.length === 0 && (
            <SpotlightCard className="p-8 text-center">
              <Repeat className="mx-auto h-7 w-7 text-[var(--a-mute)]" />
              <h2 className="mt-3 text-[16px] font-bold text-[var(--a-ink)]">No running systems yet</h2>
              <p className="mx-auto mt-1 max-w-lg text-[13px] text-[var(--a-mute)]">
                Tell Annie to set up recurring commutes with Maps links, public holiday greetings, site watchers, or renewal alerts.
              </p>
              <div className="mt-5 grid gap-2.5 text-left sm:grid-cols-3">
                {[
                  "Remind me every 3 days to go to NUTM, Lagos and launch Maps with a 5-min heads-up on Telegram",
                  "Send a simple greeting to the team every public holiday on Discord",
                  "Create an inbound webhook trigger to notify me on Telegram",
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => onAskInChat(sample)}
                    className="rounded-xl border border-[var(--a-mute)]/22 bg-[var(--a-bg)] px-3.5 py-3 text-left text-[12px] font-medium leading-relaxed text-[var(--a-ink)] transition hover:border-[var(--a-ink)]/50 hover:text-[var(--a-ink)]"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </SpotlightCard>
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
                  const { Icon, label } = automationMeta(auto.kind);
                  const maps = safeHref(auto.action.mapsUrl);
                  const paused = auto.status === "paused";
                  const busy = busyId === auto.id;
                  return (
                    <Job key={auto.id} icon={<Icon />} title={auto.title}
                      sub={<>{label} · {formatTriggerBadge(auto)}{auto.approvalRequired ? " · asks first" : ""}{auto.preAlerts.length > 0 ? ` · ${auto.preAlerts[0].offsetMinutes}m heads-up` : ""}{auto.lastResult ? ` · ${auto.lastResult}` : ""}</>}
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
        </div>

        {/* Right Sticky Rail: System Vitals + Peer A2A Hub */}
        <aside className="space-y-4" aria-label="Autopilot status and peer pairing">
          {/* System Vitals Panel */}
          <div className="rounded-2xl border border-[var(--a-mute)]/18 bg-[var(--a-bar)] p-5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--a-mute)]">System Vitals</span>
              <span className="text-[11px] font-semibold text-[var(--a-ink)]">
                {quietEnabled ? "Quiet 22–07" : "Live Dispatch"}
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="tabular-nums text-3xl font-extrabold tracking-tight text-[var(--a-ink)]">{totalSystems}</span>
              <span className="text-[12.5px] text-[var(--a-mute)]">active systems</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11.5px] text-[var(--a-ink)]">
              <span className="rounded-md border border-[var(--a-mute)]/16 bg-[var(--a-bg)] px-2 py-0.5 tabular-nums">{activeAutoCount} routines</span>
              <span className="rounded-md border border-[var(--a-mute)]/16 bg-[var(--a-bg)] px-2 py-0.5 tabular-nums">{upcomingRems.length} reminders</span>
              <span className="rounded-md border border-[var(--a-mute)]/16 bg-[var(--a-bg)] px-2 py-0.5 tabular-nums">{watchers.length} watchers</span>
            </div>

            <div className="mt-4 space-y-3 border-t border-[var(--a-mute)]/12 pt-4">
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--a-mute)]">Next Trigger</div>
                <div className="mt-0.5 truncate text-[13.5px] font-bold text-[var(--a-ink)]">{nextUp ? nextUp.title : "All quiet"}</div>
                <div className="text-[12px] text-[var(--a-ink)]">{nextUp ? formatRelative(nextUp.iso) : "Nothing scheduled yet"}</div>
              </div>

              <div className="border-t border-[var(--a-mute)]/10 pt-3">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--a-mute)]">Calendar &amp; Guardrails</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[13px] font-bold text-[var(--a-ink)]">
                  {googleCalendarConnected ? <Check className="h-3.5 w-3.5 text-[var(--a-ink)]" /> : null}
                  {googleCalendarConnected ? "Google Calendar Live" : "Local + .ics Feed"}
                </div>
                <div className="text-[12px] text-[var(--a-mute)]">
                  {pendingApprovals.length > 0 ? `${pendingApprovals.length} awaiting approval` : "Zero blocked actions"}
                </div>
              </div>
            </div>
          </div>

          {/* Peer A2A & QR Hub Card */}
          <SpotlightCard className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--a-mute)]">Peer A2A v1.0</div>
                <h2 className="mt-0.5 text-[15px] font-bold text-[var(--a-ink)]">Pair a Friend&apos;s Annie</h2>
              </div>
              <button
                type="button"
                aria-expanded={peerDrawerOpen}
                onClick={() => {
                  const next = !peerDrawerOpen;
                  setPeerDrawerOpen(next);
                  if (next) void loadPeers();
                }}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-bold transition active:scale-[0.98] ${
                  peerDrawerOpen
                    ? "border-[var(--a-ink)] bg-[var(--a-inv)] text-[var(--a-on)]"
                    : "border-[var(--a-mute)]/25 bg-[var(--a-bg)] text-[var(--a-ink)] hover:border-[var(--a-ink)]/50"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                {peerDrawerOpen ? "Hide" : "Open QR"}
              </button>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--a-mute)]">
              Scan a QR or share a 1-tap invite so two Annies can check free/busy slots and coordinate plans with dual consent.
            </p>

            {peerDrawerOpen && (
              <div className="mt-4 space-y-4 border-t border-[var(--a-mute)]/12 pt-4">
                {peerProfile?.inviteUrl && (
                  <div className="flex justify-center">
                    <div className="rounded-xl bg-white p-2.5 shadow-sm" aria-label="Scannable Annie Peer Invite QR Code">
                      <QRCodeSVG value={peerProfile.inviteUrl} size={148} level="M" />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {peerProfile && (
                    <button
                      type="button"
                      onClick={() => void handleShareInvite()}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--a-inv)] px-3 py-1.5 text-[12px] font-extrabold text-[var(--a-on)] transition hover:bg-[var(--a-ink)]"
                    >
                      {copiedId === "my-peer" ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
                      {copiedId === "my-peer" ? "Copied" : "Share Invite"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => (scanningQr ? stopQrScanner() : void startQrScanner())}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-3 py-1.5 text-[12px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)]/50"
                  >
                    {scanningQr ? <X className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
                    {scanningQr ? "Close" : "Scan QR"}
                  </button>
                  {peerProfile && (
                    <button
                      type="button"
                      onClick={() => void handleRotateSecret()}
                      aria-label="Rotate shared secret"
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[var(--a-mute)]/20 bg-[var(--a-bg)] px-3 py-1.5 text-[12px] font-semibold text-[var(--a-mute)] transition hover:text-[var(--a-ink)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Rotate
                    </button>
                  )}
                </div>

                {scanningQr && (
                  <div className="overflow-hidden rounded-xl border border-[var(--a-mute)]/25 bg-black">
                    <video ref={videoRef} playsInline muted className="max-h-52 w-full object-cover" />
                    <div className="px-3 py-1.5 text-center text-[11.5px] text-[var(--a-ink)]">
                      Point camera at your friend&apos;s Annie QR code.
                    </div>
                  </div>
                )}

                {peerContacts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 text-[11.5px] text-[var(--a-ink)]">
                    {peerContacts.map((c) => (
                      <span key={c.id} className="inline-flex items-center gap-1.5 rounded-md border border-[var(--a-mute)]/20 bg-[var(--a-bg)] px-2.5 py-1 font-medium">
                        <span>{c.friendName} ({c.peerHandle})</span>
                        <button
                          type="button"
                          aria-label={`Disconnect ${c.friendName}`}
                          onClick={() => void handleDisconnectPeer(c.id)}
                          className="text-[var(--a-mute)] transition hover:text-[var(--a-ink)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {peerHistory.length > 0 && (
                  <div className="rounded-xl border border-[var(--a-mute)]/15 bg-[var(--a-bg)]/80 p-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[var(--a-mute)]">
                      <History className="h-3.5 w-3.5" />
                      Connected Agents History
                    </div>
                    <div className="space-y-1.5">
                      {peerHistory.slice(0, 6).map((h) => (
                        <div key={h.id} className="flex items-center justify-between gap-2 text-[11.5px]">
                          <span className="truncate text-[var(--a-ink)]">
                            <strong>{h.friendName}</strong> <span className="text-[var(--a-mute)]">({h.peerHandle})</span>
                          </span>
                          <span className="shrink-0 tabular-nums text-[10.5px] text-[var(--a-mute)]">
                            {h.interactionsCount}x · {new Date(h.lastInteractedAt).toLocaleDateString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={(e) => void handlePairFriend(e)} className="space-y-2 border-t border-[var(--a-mute)]/12 pt-3">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--a-mute)]">Manual Pairing</div>
                  <input
                    type="text"
                    required
                    aria-label="Friend name"
                    value={friendName}
                    onChange={(e) => setFriendName(e.target.value)}
                    placeholder="Friend name (e.g. Tunde)"
                    className="min-h-[40px] w-full rounded-lg border border-[var(--a-mute)]/20 bg-[var(--a-bg)] px-3 text-[12.5px] text-[var(--a-ink)] placeholder-[var(--a-mute)]/70 transition focus:border-[var(--a-ink)]/50"
                  />
                  <input
                    type="text"
                    required
                    aria-label="Friend peer handle"
                    value={peerHandle}
                    onChange={(e) => setPeerHandle(e.target.value)}
                    placeholder="Friend's peer handle"
                    className="min-h-[40px] w-full rounded-lg border border-[var(--a-mute)]/20 bg-[var(--a-bg)] px-3 text-[12.5px] text-[var(--a-ink)] placeholder-[var(--a-mute)]/70 transition focus:border-[var(--a-ink)]/50"
                  />
                  <input
                    type="url"
                    required
                    aria-label="Friend peer endpoint URL"
                    value={peerEndpoint}
                    onChange={(e) => setPeerEndpoint(e.target.value)}
                    placeholder="https://.../a2a/peer/<handle>"
                    className="min-h-[40px] w-full rounded-lg border border-[var(--a-mute)]/20 bg-[var(--a-bg)] px-3 text-[12.5px] text-[var(--a-ink)] placeholder-[var(--a-mute)]/70 transition focus:border-[var(--a-ink)]/50"
                  />
                  <input
                    type="password"
                    required
                    aria-label="Friend shared secret"
                    value={sharedSecret}
                    onChange={(e) => setSharedSecret(e.target.value)}
                    placeholder="Friend's shared secret"
                    className="min-h-[40px] w-full rounded-lg border border-[var(--a-mute)]/20 bg-[var(--a-bg)] px-3 text-[12.5px] text-[var(--a-ink)] placeholder-[var(--a-mute)]/70 transition focus:border-[var(--a-ink)]/50"
                  />
                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="submit"
                      className="min-h-[40px] w-full rounded-lg bg-[var(--a-inv)] px-4 py-1.5 text-[12.5px] font-extrabold text-[var(--a-on)] transition hover:bg-[var(--a-ink)] active:scale-[0.98]"
                    >
                      Pair Friend
                    </button>
                  </div>
                  {peerMsg && <div className="text-[12px] text-[var(--a-ink)]" role="status">{peerMsg}</div>}
                </form>
              </div>
            )}
          </SpotlightCard>
        </aside>
      </div>
    </motion.div>
  );
}
