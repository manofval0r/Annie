import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  BellOff,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { IMessageIcon, TelegramIcon, WhatsAppIcon } from "../components/BrandIcons";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

export interface PairedDevice {
  id: string;
  channel: string;
  handle: string;
  verifiedAt: string;
}

interface DevicesViewProps {
  devices: PairedDevice[];
  devicesLoading: boolean;
  linkCode: string | null;
  generatingCode: boolean;
  copiedKey: string | null;
  confirmDisconnectId: string | null;
  disconnectingId: string | null;
  onRefresh: () => void;
  onGenerateLinkCode: () => Promise<string | null>;
  onCopyText: (key: string, value: string) => void;
  onSetConfirmDisconnectId: (id: string | null) => void;
  onDisconnectDevice: (id: string) => Promise<void>;
}

export default function DevicesView({
  devices,
  devicesLoading,
  linkCode,
  generatingCode,
  copiedKey,
  confirmDisconnectId,
  disconnectingId,
  onRefresh,
  onGenerateLinkCode,
  onCopyText,
  onSetConfirmDisconnectId,
  onDisconnectDevice,
}: DevicesViewProps) {
  const [pushConfig, setPushConfig] = useState<{ enabled: boolean; publicKey: string | null; subscribedCount: number } | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch("/api/push/config");
        if (res.ok && active) {
          const data = (await res.json()) as { enabled: boolean; publicKey: string | null; subscribedCount: number };
          setPushConfig(data);
        }
        if ("serviceWorker" in navigator && "PushManager" in window) {
          const reg = await navigator.serviceWorker.getRegistration("/sw.js");
          const sub = await reg?.pushManager.getSubscription();
          if (active) setPushSubscribed(Boolean(sub));
        }
      } catch {
        // non-fatal
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleTogglePush = async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushStatus("This browser does not support Web Push notifications.");
      return;
    }
    setPushBusy(true);
    setPushStatus(null);
    try {
      if (pushSubscribed) {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        const sub = await reg?.pushManager.getSubscription();
        const endpoint = sub?.endpoint;
        await sub?.unsubscribe();
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint }),
        });
        setPushSubscribed(false);
        setPushStatus("Browser alerts disabled.");
      } else {
        if (!pushConfig?.publicKey) {
          setPushStatus("Push alerts are not configured on this server.");
          return;
        }
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setPushStatus("Notification permission was denied in your browser.");
          return;
        }
        const reg = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(pushConfig.publicKey),
        });
        const res = await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subscription: sub.toJSON() }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setPushSubscribed(true);
        setPushStatus("Browser push alerts enabled for T-30m reminders & watchers.");
      }
    } catch (err) {
      setPushStatus(`Could not update push alerts: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setPushBusy(false);
    }
  };

  const uniqueChannels = Array.from(
    new Set(
      devices.map((d) =>
        d.channel === "extension"
          ? "Chrome Bridge"
          : d.channel.charAt(0).toUpperCase() + d.channel.slice(1)
      )
    )
  );

  return (
    <motion.div
      key="devices"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="mx-auto w-full max-w-4xl px-5 pb-28 pt-8 sm:px-8"
    >
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold tracking-tight text-[var(--a-ink)]">Devices</h1>
          <p className="mt-1 text-[14px] text-[var(--a-mute)]">
            Phones, chat channels, and browser bridges linked to your encrypted Annie vault.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={devicesLoading}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[var(--a-mute)]/25 px-4 text-[13px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${devicesLoading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void onGenerateLinkCode()}
            disabled={generatingCode}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[var(--a-inv)] px-5 text-[13px] font-bold text-[var(--a-on)] transition hover:opacity-90 disabled:opacity-60"
          >
            <Link2 className="h-4 w-4" />
            {generatingCode ? "Generating..." : linkCode ? "New Link Code" : "Generate Link Code"}
          </button>
        </div>
      </div>

      {/* Telemetry Strip */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--a-mute)]/15 bg-[var(--a-card)] px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--a-mute)]">Connected Devices</div>
          <div className="mt-1.5 flex items-baseline gap-2.5">
            <span className="text-[26px] font-extrabold leading-none text-[var(--a-ink)]">{devices.length}</span>
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--a-ink)]">
              <span
                className={`h-2 w-2 rounded-full ${devices.length > 0 ? "bg-[var(--a-ok)]" : "bg-[var(--a-mute)]/40"}`}
              />
              {devices.length > 0 ? "Active sync" : "None paired yet"}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--a-mute)]/15 bg-[var(--a-card)] px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--a-mute)]">Active Channels</div>
          <div className="mt-1.5 truncate text-[15px] font-extrabold text-[var(--a-ink)]">
            {uniqueChannels.length > 0 ? uniqueChannels.join(" · ") : "Web only"}
          </div>
          <div className="mt-1 text-[12px] text-[var(--a-mute)]">
            {uniqueChannels.length > 0 ? "Shared timeline & alerts" : "Add Telegram, Discord, or Chrome below"}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--a-mute)]/15 bg-[var(--a-card)] px-4 py-3.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--a-mute)]">Vault Security</div>
          <div className="mt-1.5 flex items-center gap-2 text-[15px] font-extrabold text-[var(--a-ink)]">
            <ShieldCheck className="h-4 w-4 text-[var(--a-ok)]" />
            <span>AES-256-GCM</span>
          </div>
          <div className="mt-1 text-[12px] text-[var(--a-mute)]">Single-use 15m pairing codes · Revoke anytime</div>
        </div>
      </div>

      {/* Active Link Code Banner */}
      <AnimatePresence>
        {linkCode && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--a-ink)]/30 bg-[var(--a-card)] px-5 py-4"
          >
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--a-mute)]">
                Active Pairing Code · Single-use · Expires in 15 min
              </div>
              <div className="mt-1 flex items-center gap-3">
                <span className="font-mono text-[22px] font-extrabold tracking-wide text-[var(--a-ink)]">
                  {linkCode}
                </span>
                <button
                  type="button"
                  onClick={() => onCopyText("device-link-code", linkCode)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-3 text-[12px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)]"
                >
                  {copiedKey === "device-link-code" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--a-ok)]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Code
                    </>
                  )}
                </button>
              </div>
            </div>
            <a
              href={`https://t.me/nianniebot?start=${encodeURIComponent(linkCode)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[var(--a-inv)] px-4 text-[13px] font-bold text-[var(--a-on)] transition hover:opacity-90"
            >
              <TelegramIcon className="h-4 w-4" />
              Open in Telegram
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Connected Devices List */}
      <section className="mb-8" aria-label="Connected devices">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[13px] font-extrabold uppercase tracking-wider text-[var(--a-mute)]">
            Connected Devices ({devices.length})
          </h2>
          {devices.length > 0 && (
            <span className="text-[12px] text-[var(--a-mute)]">Disconnecting requires confirmation</span>
          )}
        </div>

        {devices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--a-mute)]/25 bg-[var(--a-card)]/50 px-6 py-8 text-center">
            <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl border border-[var(--a-mute)]/20 bg-[var(--a-bg)]">
              <Smartphone className="h-5 w-5 text-[var(--a-mute)]" />
            </div>
            <div className="text-[15px] font-bold text-[var(--a-ink)]">No external devices linked yet</div>
            <p className="mx-auto mt-1 max-w-md text-[13px] text-[var(--a-mute)]">
              Pair Telegram, Discord, or the Chrome Session Bridge below to share one encrypted vault and get proactive alerts on the go.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {devices.map((dev) => {
              const channelLabel =
                dev.channel === "telegram"
                  ? "Telegram"
                  : dev.channel === "discord"
                    ? "Discord"
                    : dev.channel === "extension"
                      ? "Chrome Session Bridge"
                      : dev.channel === "whatsapp"
                        ? "WhatsApp"
                        : dev.channel === "imessage"
                          ? "iMessage"
                          : dev.channel;
              const isConfirming = confirmDisconnectId === dev.id;
              const isBusy = disconnectingId === dev.id;
              const verifiedText = dev.verifiedAt
                ? new Date(dev.verifiedAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })
                : "Connected";
              return (
                <div
                  key={dev.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--a-mute)]/18 bg-[var(--a-card)] px-4 py-3.5 transition hover:border-[var(--a-mute)]/35"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--a-mute)]/20 bg-[var(--a-bg)] text-[var(--a-ink)]">
                      {dev.channel === "telegram" ? (
                        <TelegramIcon className="h-5 w-5" />
                      ) : dev.channel === "whatsapp" ? (
                        <WhatsAppIcon className="h-5 w-5" />
                      ) : dev.channel === "imessage" ? (
                        <IMessageIcon className="h-5 w-5" />
                      ) : dev.channel === "extension" ? (
                        <Globe className="h-5 w-5" />
                      ) : (
                        <MessageSquare className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14.5px] font-extrabold text-[var(--a-ink)]">{channelLabel}</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--a-ok)]/15 px-2 py-0.5 text-[11px] font-bold text-[var(--a-ok)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--a-ok)]" />
                          Connected
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[var(--a-mute)]">
                        <span className="font-mono text-[var(--a-ink)]">{dev.handle}</span>
                        <span>·</span>
                        <span>Linked {verifiedText}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void onDisconnectDevice(dev.id)}
                          disabled={isBusy}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-red-500/90 px-3.5 text-[12.5px] font-bold text-white transition hover:bg-red-500 disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {isBusy ? "Disconnecting..." : "Confirm Disconnect"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetConfirmDisconnectId(null)}
                          disabled={isBusy}
                          className="inline-flex min-h-[38px] items-center rounded-xl border border-[var(--a-mute)]/25 px-3 text-[12.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)] hover:text-[var(--a-ink)]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSetConfirmDisconnectId(dev.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--a-mute)]/20 px-3.5 text-[12.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-err)]/60 hover:text-[var(--a-err)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Disconnect
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Offline Browser Push Alerts (VAPID) */}
      {pushConfig?.enabled && (
        <section className="mb-8" aria-label="Browser push notifications">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--a-mute)]/20 bg-[var(--a-card)] px-5 py-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--a-mute)]/20 bg-[var(--a-bg)] text-[var(--a-ink)]">
                {pushSubscribed ? <Bell className="h-5 w-5 text-[var(--a-ok)]" /> : <BellOff className="h-5 w-5 text-[var(--a-mute)]" />}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-extrabold text-[var(--a-ink)]">Offline Browser Alerts</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      pushSubscribed
                        ? "bg-[var(--a-ok)]/15 text-[var(--a-ok)]"
                        : "border border-[var(--a-mute)]/20 text-[var(--a-mute)]"
                    }`}
                  >
                    {pushSubscribed ? "Active on this browser" : "Off"}
                  </span>
                </div>
                <p className="mt-0.5 text-[12.5px] text-[var(--a-mute)]">
                  Receive encrypted Web Push alerts for T-30m reminders and background watcher changes even when this tab is closed.
                </p>
                {pushStatus && <div className="mt-1 text-[12px] font-semibold text-[var(--a-ink)]">{pushStatus}</div>}
              </div>
            </div>
            <button
              type="button"
              disabled={pushBusy}
              onClick={() => void handleTogglePush()}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-bold transition disabled:opacity-50 ${
                pushSubscribed
                  ? "border border-[var(--a-mute)]/25 bg-[var(--a-bg)] text-[var(--a-ink)] hover:border-[var(--a-ink)] hover:text-[var(--a-ink)]"
                  : "bg-[var(--a-inv)] text-[var(--a-on)] hover:opacity-90"
              }`}
            >
              {pushSubscribed ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
              {pushBusy ? "Updating..." : pushSubscribed ? "Disable Alerts" : "Enable Browser Alerts"}
            </button>
          </div>
        </section>
      )}

      {/* Add a Device — Connection Methods */}
      <section aria-label="Add a device">
        <div className="mb-3">
          <h2 className="text-[13px] font-extrabold uppercase tracking-wider text-[var(--a-mute)]">Add a Device</h2>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl border border-[var(--a-mute)]/18 bg-[var(--a-card)] p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--a-mute)]/20 bg-[var(--a-bg)]">
                    <TelegramIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[15px] font-extrabold text-[var(--a-ink)]">Telegram</div>
                    <div className="text-[12px] text-[var(--a-mute)]">@nianniebot · Live reactions & T-30m alerts</div>
                  </div>
                </div>
                <span className="rounded-full border border-[var(--a-mute)]/20 px-2.5 py-0.5 text-[11px] font-bold text-[var(--a-ink)]">
                  1-Tap
                </span>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-[var(--a-ink)]">
                Generate a single-use code and tap Open in Telegram, or paste{" "}
                <code className="rounded bg-[var(--a-bg)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--a-ink)]">
                  {linkCode || "LINK-XXXXXX"}
                </code>{" "}
                directly in your chat with <strong className="text-[var(--a-ink)]">@nianniebot</strong>.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {linkCode ? (
                <a
                  href={`https://t.me/nianniebot?start=${encodeURIComponent(linkCode)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--a-inv)] px-4 text-[12.5px] font-bold text-[var(--a-on)] transition hover:opacity-90"
                >
                  Open in Telegram
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => void onGenerateLinkCode()}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--a-inv)] px-4 text-[12.5px] font-bold text-[var(--a-on)] transition hover:opacity-90"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Generate Code for Telegram
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[var(--a-mute)]/18 bg-[var(--a-card)] p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--a-mute)]/20 bg-[var(--a-bg)] text-[var(--a-ink)]">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[15px] font-extrabold text-[var(--a-ink)]">Discord</div>
                    <div className="text-[12px] text-[var(--a-mute)]">/annie slash command · DMs & Servers</div>
                  </div>
                </div>
                <span className="rounded-full border border-[var(--a-mute)]/20 px-2.5 py-0.5 text-[11px] font-bold text-[var(--a-ink)]">
                  Slash App
                </span>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-[var(--a-ink)]">
                In any DM or server where Annie is installed, run{" "}
                <code className="rounded bg-[var(--a-bg)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--a-ink)]">
                  /annie {linkCode || "LINK-XXXXXX"}
                </code>{" "}
                to link Discord to this vault.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const code = linkCode || (await onGenerateLinkCode());
                  if (code) onCopyText("discord-cmd", `/annie ${code}`);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-4 text-[12.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)]"
              >
                {copiedKey === "discord-cmd" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--a-ok)]" />
                    Copied /annie command
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy /annie Link Command
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[var(--a-mute)]/18 bg-[var(--a-card)] p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--a-mute)]/20 bg-[var(--a-bg)] text-[var(--a-ink)]">
                    <Globe className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[15px] font-extrabold text-[var(--a-ink)]">Chrome Session Bridge</div>
                    <div className="text-[12px] text-[var(--a-mute)]">Manifest V3 Extension · Sync logged-in tabs</div>
                  </div>
                </div>
                <span className="rounded-full border border-[var(--a-mute)]/20 px-2.5 py-0.5 text-[11px] font-bold text-[var(--a-ink)]">
                  Browser
                </span>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-[var(--a-ink)]">
                Load <code className="rounded bg-[var(--a-bg)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--a-ink)]">extension/</code> via{" "}
                <code className="rounded bg-[var(--a-bg)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--a-ink)]">chrome://extensions</code> and paste your pairing code into the popup to sync site sessions with AES-256-GCM encryption.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const code = linkCode || (await onGenerateLinkCode());
                  if (code) onCopyText("ext-code", code);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-4 text-[12.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)]"
              >
                {copiedKey === "ext-code" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--a-ok)]" />
                    Copied Extension Code
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Code for Extension
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[var(--a-mute)]/18 bg-[var(--a-card)] p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--a-mute)]/20 bg-[var(--a-bg)]">
                    <WhatsAppIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[15px] font-extrabold text-[var(--a-ink)]">WhatsApp &amp; iMessage</div>
                    <div className="text-[12px] text-[var(--a-mute)]">Cloud Webhook · BlueBubbles Bridge</div>
                  </div>
                </div>
                <span className="rounded-full border border-[var(--a-mute)]/20 px-2.5 py-0.5 text-[11px] font-bold text-[var(--a-ink)]">
                  Code Pair
                </span>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-[var(--a-ink)]">
                Send your single-use{" "}
                <code className="rounded bg-[var(--a-bg)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--a-ink)]">
                  {linkCode || "LINK-XXXXXX"}
                </code>{" "}
                code from your WhatsApp Cloud or BlueBubbles chat to connect it.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const code = linkCode || (await onGenerateLinkCode());
                  if (code) onCopyText("wa-code", code);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-4 text-[12.5px] font-bold text-[var(--a-ink)] transition hover:border-[var(--a-ink)]"
              >
                {copiedKey === "wa-code" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--a-ok)]" />
                    Copied Pairing Code
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Pairing Code
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
