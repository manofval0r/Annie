import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { BellRing, Globe, MessageSquare } from "lucide-react";
import { IMessageIcon, TelegramIcon, WhatsAppIcon } from "../components/BrandIcons";
import { PixelAnnie } from "../components/PixelAnnie";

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

/** Seconds left on the code, counting from when it appeared. */
function useExpiry(code: string | null) {
  const [left, setLeft] = useState(900);
  useEffect(() => {
    if (!code) return;
    const end = Date.now() + 900_000;
    setLeft(900);
    const t = setInterval(() => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000))), 1000);
    return () => clearInterval(t);
  }, [code]);
  return left;
}

/** One way to reach her: its own colour, a big drawing in the corner, what is linked written on it. */
function Block({ name, line, colour, art, wide, children }: { name: string; line: string; colour: string; art: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section aria-label={name} className={`group relative flex min-h-[230px] flex-col overflow-hidden p-4 text-white ${wide ? "sm:col-span-2" : ""}`} style={{ background: colour }}>
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-5 -right-4 opacity-30 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 motion-reduce:transform-none [&>svg]:size-[150px]">{art}</div>
      <h2 className="relative text-[22px] font-black leading-tight">{name}</h2>
      <p className="relative mt-0.5 max-w-[34ch] text-[13px] opacity-85">{line}</p>
      <div className="relative mt-auto space-y-2 pt-4">{children}</div>
    </section>
  );
}

const solid = "inline-flex min-h-[44px] w-fit items-center justify-center rounded-full bg-white px-5 text-[13px] font-extrabold text-[#0D0E11] disabled:opacity-60";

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

  const left = useExpiry(linkCode);
  const live = linkCode && left > 0 ? linkCode : null;
  const of = (channel: string) => devices.filter((d) => d.channel === channel);

  const linked = (channel: string) => of(channel).map((d) => (
    <div key={d.id} className="flex items-center gap-2 rounded-[18px] bg-black/25 py-1.5 pl-3 pr-1.5">
      <i className="size-2 shrink-0 rounded-full bg-[#4ADE80]" />
      <span className="min-w-0 flex-1 truncate text-[13px] font-extrabold">{d.handle || "Linked"}</span>
      {confirmDisconnectId === d.id ? (
        <>
          <button type="button" className="min-h-[40px] rounded-full bg-white px-3 text-[12px] font-extrabold text-[#B3261E]" disabled={disconnectingId === d.id}
            onClick={() => void onDisconnectDevice(d.id)}>{disconnectingId === d.id ? "Unlinking…" : "Yes, unlink"}</button>
          <button type="button" className="min-h-[40px] rounded-full px-3 text-[12px] font-extrabold" onClick={() => onSetConfirmDisconnectId(null)}>Keep</button>
        </>
      ) : (
        <button type="button" className="min-h-[40px] rounded-full px-3 text-[12px] font-extrabold opacity-85" onClick={() => onSetConfirmDisconnectId(d.id)}>Unlink</button>
      )}
    </div>
  ));

  const others = ([["whatsapp", "WhatsApp", "#1F7A4C", <WhatsAppIcon />], ["imessage", "iMessage", "#1F6FD1", <IMessageIcon />], ["discord", "Discord", "#454FBF", <MessageSquare />]] as Array<[string, string, string, ReactNode]>)
    .filter(([channel]) => of(channel).length > 0);

  return (
    <motion.div key="devices" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="mx-auto w-full max-w-[860px] px-4 pb-28 pt-20 sm:px-6">
      <h1 className="sr-only">Devices</h1>
      <div className="overflow-hidden rounded-[26px]">
        {/* The one thing to do here: get a code and send it from the other place. */}
        <section aria-label="Link a device" className="relative overflow-hidden px-5 pb-6 pt-7 text-center text-white" style={{ background: "linear-gradient(180deg,#141B3C 0%,#3B2A63 55%,#C0604F 100%)" }}>
          <span aria-hidden="true" className="absolute right-6 top-6 size-10 rounded-full bg-[#FBE9B7] shadow-[0_0_40px_12px_rgba(251,233,183,.35)]" />
          <div className="flex justify-center"><PixelAnnie scale={2} /></div>
          {live ? (
            <>
              <p className="mt-3 text-[13px] font-extrabold opacity-85">Send this to Annie from the other device</p>
              <button type="button" onClick={() => onCopyText("device-link-code", live)} aria-label={`Copy code ${live}`} className="mt-2 flex w-full flex-wrap justify-center gap-1">
                {[...live].map((c, i) => c === "-"
                  ? <span key={i} className="w-2" />
                  : <span key={i} className="flex h-12 w-8 items-center justify-center rounded-[10px] bg-white text-[22px] font-black text-[#141B3C]">{c}</span>)}
              </button>
              <p className="mt-2 text-[12px] font-bold tabular-nums opacity-85">{copiedKey === "device-link-code" ? "Copied" : "Tap to copy"} · works once · {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <a className={solid} href={`https://t.me/nianniebot?start=${encodeURIComponent(live)}`} target="_blank" rel="noopener noreferrer">Open Telegram</a>
                <button type="button" className="min-h-[44px] rounded-full px-4 text-[13px] font-extrabold" onClick={onRefresh} disabled={devicesLoading}>{devicesLoading ? "Checking…" : "I’ve sent it"}</button>
              </div>
            </>
          ) : (
            <>
              <h2 className="mt-3 text-[30px] font-black leading-tight">Take me with you</h2>
              <p className="mx-auto mt-1 max-w-[34ch] text-[14px] opacity-85">{devices.length ? `${devices.length} linked. One code adds another, with the same memory.` : "One code links your phone. Same memory, same reminders."}</p>
              <button type="button" className={`${solid} mt-4`} disabled={generatingCode} onClick={() => void onGenerateLinkCode()}>{generatingCode ? "Making one…" : "Get a code"}</button>
            </>
          )}
        </section>
        <div className="grid grid-cols-1 sm:grid-cols-2">
          <Block name="Telegram" line="Chat with her and get your alerts there." colour="#1D7FB8" art={<TelegramIcon />} wide={others.length % 2 === 1}>
            {linked("telegram")}
            {of("telegram").length === 0 && <button type="button" className={solid} disabled={generatingCode} onClick={() => void onGenerateLinkCode()}>Link Telegram</button>}
          </Block>
          <Block name="Alerts in this browser" line="A nudge 30 minutes before, and when a watched page changes." colour="#A8491A" art={<BellRing />}>
            {pushStatus && <p role="status" className="text-[12px] font-bold">{pushStatus}</p>}
            <button type="button" role="switch" aria-checked={pushSubscribed} disabled={pushBusy} onClick={() => void handleTogglePush()} className="flex min-h-[44px] items-center gap-3 text-[13px] font-extrabold disabled:opacity-60">
              <span className={`flex h-8 w-14 items-center rounded-full p-1 transition-colors ${pushSubscribed ? "justify-end bg-[#4ADE80]" : "justify-start bg-black/35"}`}><span className="size-6 rounded-full bg-white" /></span>
              {pushSubscribed ? "On" : "Off"}
            </button>
          </Block>
          <Block name="Chrome extension" line="Enter a code in the extension to link this browser to her." colour="#2F6B4F" art={<Globe />}>
            {linked("extension")}
            {of("extension").length === 0 && <button type="button" className={solid} disabled={generatingCode} onClick={() => void onGenerateLinkCode()}>Get a code</button>}
          </Block>
          {others.map(([channel, name, colour, art]: [string, string, string, ReactNode]) => (
            <Block key={channel} name={name} line="Linked to the same Annie." colour={colour} art={art}>{linked(channel)}</Block>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
