import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Camera, Check, Copy, History, RefreshCw, Share2, ShieldCheck, Trash2, X } from "lucide-react";

/** Pairing with a friend's Annie: invite, scan, the friends you have. Lives in the Friends block on Integrations. */
export default function FriendsPanel() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [peerDrawerOpen] = useState(true);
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

  useEffect(() => { void loadPeers(); }, []);

  return (
          <div>
            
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
          </div>
  );
}
