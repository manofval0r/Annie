import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bell,
  Bookmark,
  Calendar,
  Cat,
  CreditCard,
  Eraser,
  Globe,
  Hash,
  Mail,
  Mic,
  MicOff,
  Moon,
  Paperclip,
  Radar,
  Repeat,
  Search,
  ShieldAlert,
  Slash,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { AnnieMascot } from "./AnnieMascot";
import { AttachButton, Chips, accept, type Pick } from "./AttachTray";

type SpeechRecCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

interface SlashItem {
  command: string;
  description: string;
  category: "Life Admin" | "Integrations" | "Mascot" | "Safety";
  argsHint?: string;
  Icon: typeof Sparkles;
  destructive?: boolean;
}

interface HashItem {
  tag: string;
  description: string;
  category: "Channels" | "Urgency" | "Places" | "Friends" | "Scope";
}

const SLASH_ITEMS: SlashItem[] = [
  { command: "brief", description: "Daily briefing: weather, calendar, inbox & holidays", category: "Life Admin", Icon: Sparkles },
  { command: "remind", description: "Schedule a reminder + .ics + Google Calendar sync", category: "Life Admin", argsHint: "<what & when>", Icon: Bell },
  { command: "automate", description: "Recurring commute, cron, holiday, or condition routine", category: "Life Admin", argsHint: "<routine>", Icon: Repeat },
  { command: "autopilot", description: "List active routines, watchers & holds", category: "Life Admin", Icon: Radar },
  { command: "quiet", description: "Toggle Quiet Hours (22:00–07:00) + Morning Digest", category: "Life Admin", argsHint: "[on|off]", Icon: Moon },
  { command: "mail", description: "Unread inbox summary or search Gmail", category: "Integrations", argsHint: "[query]", Icon: Mail },
  { command: "cal", description: "View Google Calendar or plan your month", category: "Integrations", argsHint: "[today|week|month]", Icon: Calendar },
  { command: "ask-friend", description: "Coordinate availability & tickets with a friend's Annie", category: "Integrations", argsHint: "<friend & plan>", Icon: Users },
  { command: "watch", description: "Monitor a URL for changes or check active watchers", category: "Integrations", argsHint: "<https://...>", Icon: Radar },
  { command: "browse", description: "Visit a live webpage with headless Chromium", category: "Integrations", argsHint: "<https://...>", Icon: Globe },
  { command: "subs", description: "Subscription Radar & monthly burn", category: "Integrations", Icon: CreditCard },
  { command: "remember", description: "Save a fact or note to bi-temporal memory", category: "Integrations", argsHint: "<note>", Icon: Bookmark },
  { command: "recall", description: "Search saved memories", category: "Integrations", argsHint: "<query>", Icon: Search },
  { command: "cat", description: "Mascot skills: nap, zoomies, status, or toggle", category: "Mascot", argsHint: "[nap|zoomies|status]", Icon: Cat },
  { command: "clean", description: "Return to the calm landing canvas", category: "Safety", Icon: Eraser },
  { command: "stop", description: "Emergency kill switch — abort active run", category: "Safety", Icon: ShieldAlert, destructive: true },
];

const BASE_HASH_ITEMS: HashItem[] = [
  { tag: "telegram", category: "Channels", description: "Deliver alert or reply via Telegram" },
  { tag: "push", category: "Channels", description: "Deliver via browser Web Push" },
  { tag: "discord", category: "Channels", description: "Deliver via saved Discord webhook" },
  { tag: "email", category: "Channels", description: "Draft or send via Gmail" },
  { tag: "quiet", category: "Urgency", description: "Hold for Morning Digest during Quiet Hours" },
  { tag: "urgent", category: "Urgency", description: "Bypass Quiet Hours and notify immediately" },
  { tag: "nutm", category: "Places", description: "NUTM, Lagos destination context" },
  { tag: "lagos", category: "Places", description: "Lagos weather & location context" },
  { tag: "home", category: "Places", description: "Your saved Home place" },
  { tag: "school", category: "Places", description: "Your saved School place" },
  { tag: "calendar", category: "Scope", description: "Scope task to Google Calendar" },
  { tag: "gmail", category: "Scope", description: "Scope task to Gmail" },
  { tag: "autopilot", category: "Scope", description: "Scope to Autopilot routines" },
];

interface FloatingComposerProps {
  onSend: (text: string) => Promise<void>;
  /** Send a message with up to four photos or files. The text may be empty when there are files. */
  onSendFiles: (text: string, files: File[]) => Promise<void>;
  disabled?: boolean;
  draft?: string;
  onDraftConsumed?: () => void;
  showCat?: boolean;
  mascotMood?: "rest" | "nap" | "purr" | "zoomies";
  statusLabel?: string;
  inputHistory?: string[];
  dynamicHashTags?: Array<{ tag: string; description: string }>;
}

export function FloatingComposer({
  onSend,
  onSendFiles,
  disabled,
  draft,
  onDraftConsumed,
  showCat = false,
  mascotMood,
  statusLabel,
  inputHistory = [],
  dynamicHashTags = [],
}: FloatingComposerProps) {
  const [text, setText] = useState("");
  const [activeCmd, setActiveCmd] = useState<string | null>(null);
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [savedDraft, setSavedDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [menuDismissed, setMenuDismissed] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [pickNote, setPickNote] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recRef = useRef<InstanceType<SpeechRecCtor> | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);

  const SpeechRec: SpeechRecCtor | undefined =
    typeof window !== "undefined"
      ? ((window as unknown as { SpeechRecognition?: SpeechRecCtor; webkitSpeechRecognition?: SpeechRecCtor })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: SpeechRecCtor }).webkitSpeechRecognition)
      : undefined;
  const canRecordAudio =
    Boolean(SpeechRec) || (typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia));

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  // Detect active `/` (at start when no command pill locked) or `#` (after whitespace or start) trigger
  const trigger = useMemo<{ mode: "slash" | "hash"; query: string; tokenStart: number } | null>(() => {
    if (menuDismissed || disabled) return null;
    if (!activeCmd && text.startsWith("/")) {
      const m = text.match(/^\/([a-z0-9_-]*)$/i);
      if (m) return { mode: "slash", query: m[1].toLowerCase(), tokenStart: 0 };
    }
    const hashMatch = text.match(/(^|\s)#([a-z0-9_-]*)$/i);
    if (hashMatch) {
      const q = hashMatch[2].toLowerCase();
      const tokenStart = text.length - q.length - 1;
      return { mode: "hash", query: q, tokenStart };
    }
    return null;
  }, [text, activeCmd, menuDismissed, disabled]);

  const allHashItems = useMemo<HashItem[]>(() => {
    const dynamic: HashItem[] = dynamicHashTags.map((d) => ({
      tag: d.tag.toLowerCase(),
      category: "Friends",
      description: d.description,
    }));
    return [...dynamic, ...BASE_HASH_ITEMS];
  }, [dynamicHashTags]);

  const filteredItems = useMemo(() => {
    if (!trigger) return [];
    const q = trigger.query;
    if (trigger.mode === "slash") {
      return SLASH_ITEMS.filter(
        (it) => !q || it.command.includes(q) || it.description.toLowerCase().includes(q) || it.category.toLowerCase().includes(q)
      ).slice(0, 8);
    }
    return allHashItems
      .filter((it) => !activeTags.includes(it.tag) && (!q || it.tag.includes(q) || it.description.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [trigger, allHashItems, activeTags]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [trigger?.mode, trigger?.query]);

  const selectSlash = (cmd: string) => {
    setActiveCmd(cmd);
    setText("");
    setMenuDismissed(false);
    inputRef.current?.focus();
  };

  const selectHash = (tag: string) => {
    if (!trigger) return;
    if (!activeTags.includes(tag)) setActiveTags((prev) => [...prev, tag]);
    const before = text.slice(0, trigger.tokenStart).replace(/\s+$/, "");
    setText(before ? `${before} ` : "");
    setMenuDismissed(false);
    inputRef.current?.focus();
  };

  const toggleVoice = async () => {
    if (disabled) return;
    if (listening) {
      recRef.current?.stop();
      if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") {
        mediaRecRef.current.stop();
      }
      setListening(false);
      return;
    }

    // Fast zero-Neuron path when browser Web Speech API is supported
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.continuous = false;
        rec.interimResults = true;
        rec.lang = navigator.language || "en-US";
        const base = text.trim();
        rec.onresult = (ev) => {
          let spoken = "";
          for (let i = 0; i < ev.results.length; i++) {
            spoken += ev.results[i]?.[0]?.transcript || "";
          }
          setText(base ? `${base} ${spoken.trim()}` : spoken.trim());
        };
        rec.onerror = () => setListening(false);
        rec.onend = () => {
          setListening(false);
          inputRef.current?.focus();
        };
        recRef.current = rec;
        setListening(true);
        rec.start();
        return;
      } catch {
        setListening(false);
      }
    }

    // Universal fallback: record via MediaRecorder -> Workers AI @cf/deepgram/nova-3
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setListening(false);
        const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
        if (blob.size === 0) return;
        const form = new FormData();
        form.append("audio", blob, "voice.webm");
        const res = await fetch("/api/voice/transcribe", { method: "POST", body: form }).catch(() => null);
        if (res?.ok) {
          const data = (await res.json().catch(() => ({}))) as { text?: string };
          if (data.text) {
            setText((cur) => (cur.trim() ? `${cur.trim()} ${data.text}` : data.text!));
            inputRef.current?.focus();
          }
        }
      };
      mediaRecRef.current = mr;
      setListening(true);
      mr.start();
    } catch {
      setListening(false);
    }
  };

  useEffect(() => {
    if (draft) {
      setActiveCmd(null);
      setActiveTags([]);
      setText(draft);
      setHistoryIdx(-1);
      setMenuDismissed(false);
      onDraftConsumed?.();
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [draft, onDraftConsumed]);

  const composeFinalText = () => {
    const parts: string[] = [];
    if (activeCmd) parts.push(`/${activeCmd}`);
    if (activeTags.length > 0) parts.push(activeTags.map((t) => `#${t}`).join(" "));
    if (text.trim()) parts.push(text.trim());
    return parts.join(" ").trim();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Never submit while the `/` or `#` search modal is open — lock the highlighted pill instead
    if (trigger && filteredItems.length > 0) {
      const picked = filteredItems[selectedIdx] ?? filteredItems[0];
      if (picked) {
        if (trigger.mode === "slash") selectSlash((picked as SlashItem).command);
        else selectHash((picked as HashItem).tag);
      }
      return;
    }
    const clean = composeFinalText();
    if ((!clean && picks.length === 0) || disabled) return;
    if (picks.length > 0) {
      const files = picks.map((p) => p.file);
      setPicks([]);
      setPickNote(null);
      setText("");
      await onSendFiles(clean, files);
      return;
    }
    setText("");
    setActiveCmd(null);
    setActiveTags([]);
    setHistoryIdx(-1);
    setSavedDraft("");
    setMenuDismissed(false);
    await onSend(clean);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // 1. Floating `/` or `#` search modal keyboard navigation (Enter/Tab selects instead of submitting)
    if (trigger && filteredItems.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => (i + 1) % filteredItems.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => (i - 1 + filteredItems.length) % filteredItems.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const picked = filteredItems[selectedIdx] ?? filteredItems[0];
        if (picked) {
          if (trigger.mode === "slash") selectSlash((picked as SlashItem).command);
          else selectHash((picked as HashItem).tag);
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMenuDismissed(true);
        return;
      }
    }

    // 2. Single-backspace removal of locked `#` tag or `/` command pill when text is empty
    if (e.key === "Backspace" && text.length === 0) {
      if (activeTags.length > 0) {
        e.preventDefault();
        setActiveTags((prev) => prev.slice(0, -1));
        return;
      }
      if (activeCmd) {
        e.preventDefault();
        setActiveCmd(null);
        return;
      }
    }

    // 3. Input history navigation
    if (inputHistory.length === 0) return;
    if (e.key === "ArrowUp") {
      if (historyIdx === -1 && text.trim().length > 0) return;
      e.preventDefault();
      if (historyIdx === -1) setSavedDraft(text);
      const next = Math.min(historyIdx + 1, inputHistory.length - 1);
      setHistoryIdx(next);
      setText(inputHistory[inputHistory.length - 1 - next] ?? "");
    } else if (e.key === "ArrowDown" && historyIdx >= 0) {
      e.preventDefault();
      const next = historyIdx - 1;
      setHistoryIdx(next);
      setText(next === -1 ? savedDraft : (inputHistory[inputHistory.length - 1 - next] ?? ""));
    }
  };

  const canSend = (Boolean(composeFinalText()) || picks.length > 0) && !disabled;
  const addFiles = (list: File[]) => {
    const { ok, note } = accept(list, picks.length);
    setPicks((p) => [...p, ...ok]);
    setPickNote(note);
    inputRef.current?.focus();
  };
  const removePick = (id: string) => {
    setPicks((p) => {
      const gone = p.find((x) => x.id === id);
      if (gone?.url) URL.revokeObjectURL(gone.url);
      return p.filter((x) => x.id !== id);
    });
    setPickNote(null);
  };
  const activeOptionId = trigger && filteredItems[selectedIdx] ? `composer-opt-${selectedIdx}` : undefined;

  return (
    <div className="pointer-events-none fixed bottom-[calc(3.6rem+env(safe-area-inset-bottom))] left-0 right-0 z-20 flex flex-col items-center bg-gradient-to-t from-[var(--a-bg)] via-[var(--a-bg)]/95 to-transparent px-4 pb-3 pt-8 sm:px-6 sm:pr-14 md:bottom-0 md:left-60 md:pb-6">
      <div className="relative w-full max-w-5xl">
        {/* Instant `/` or `#` Command Search Modal (zero open/close animation per Emil Kowalski keyboard-frequency rule) */}
        {trigger && (
          <div
            role="listbox"
            aria-label={trigger.mode === "slash" ? "Slash commands" : "Context hashtags"}
            className="pointer-events-auto mb-2.5 overflow-hidden rounded-2xl border border-[var(--a-mute)]/25 bg-[var(--a-bar)]/98 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-[var(--a-mute)]/12 px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--a-mute)]">
              <span>
                {trigger.mode === "slash" ? "Commands (/)" : "Context & Routing (#)"}
                {trigger.query ? ` · filtering "${trigger.query}"` : ""}
              </span>
              <span className="hidden text-[10.5px] font-medium normal-case tracking-normal sm:inline">
                ↑↓ navigate · Enter/Tab insert · Esc close
              </span>
            </div>
            {filteredItems.length === 0 ? (
              <div className="px-4 py-3 text-[12.5px] text-[var(--a-mute)]">
                No matching {trigger.mode === "slash" ? "commands" : "tags"} for &ldquo;{trigger.query}&rdquo;.
              </div>
            ) : (
              <div className="annie-scroll max-h-64 overflow-y-auto py-1 pr-1">
                {filteredItems.map((item, idx) => {
                  const isSel = idx === selectedIdx;
                  if (trigger.mode === "slash") {
                    const s = item as SlashItem;
                    const Icon = s.Icon;
                    return (
                      <button
                        key={s.command}
                        id={`composer-opt-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={isSel}
                        onMouseEnter={() => setSelectedIdx(idx)}
                        onClick={() => selectSlash(s.command)}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors duration-100 ${
                          isSel ? "bg-[var(--a-inv)]/12 text-[var(--a-ink)]" : "text-[var(--a-ink)] hover:bg-[var(--a-inv)]/6"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Icon className={`h-4 w-4 shrink-0 ${s.destructive ? "text-amber-300" : "text-[var(--a-mute)]"}`} />
                          <span className="font-mono text-[13px] font-bold text-[var(--a-ink)]">/{s.command}</span>
                          {s.argsHint && <span className="hidden text-[12px] text-[var(--a-mute)] sm:inline">{s.argsHint}</span>}
                        </div>
                        <span className="truncate text-[12px] text-[var(--a-mute)]">{s.description}</span>
                      </button>
                    );
                  }
                  const h = item as HashItem;
                  return (
                    <button
                      key={h.tag}
                      id={`composer-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => selectHash(h.tag)}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors duration-100 ${
                        isSel ? "bg-[var(--a-inv)]/12 text-[var(--a-ink)]" : "text-[var(--a-ink)] hover:bg-[var(--a-inv)]/6"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Hash className="h-3.5 w-3.5 shrink-0 text-[var(--a-mute)]" />
                        <span className="font-mono text-[13px] font-bold text-[var(--a-ink)]">#{h.tag}</span>
                        <span className="rounded border border-[var(--a-mute)]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--a-mute)]">
                          {h.category}
                        </span>
                      </div>
                      <span className="truncate text-[12px] text-[var(--a-mute)]">{h.description}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Dynamic live progress status right above the composer when Annie is working */}
        <AnimatePresence>
          {disabled && statusLabel && (
            <motion.div
              key="composer-status"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.16 }}
              className="mb-2 flex items-center gap-2 pl-2 text-[12.5px] font-bold text-[var(--a-ink)]"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--a-inv)]" />
              <span>{statusLabel}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <Chips picks={picks} onRemove={removePick} note={pickNote} />
        <div
          className={`flex w-full min-w-0 items-center gap-1.5 rounded-[32px] transition-shadow sm:gap-2.5 ${dragging ? "ring-2 ring-[var(--a-ok)]" : ""}`}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("Files")) {
              e.preventDefault();
              setDragging(true);
            }
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFiles(Array.from(e.dataTransfer.files));
          }}
        >
          <AttachButton disabled={disabled} onFiles={addFiles} count={picks.length} />

          <form
            onSubmit={handleSubmit}
            className="pointer-events-auto flex min-w-0 flex-1 items-center gap-1 rounded-[28px] border border-[var(--a-mute)]/30 bg-[var(--a-card)]/95 py-1.5 pl-2 pr-1.5 shadow-2xl backdrop-blur-md transition-colors focus-within:border-[var(--a-ink)] sm:gap-1.5 sm:pl-2.5"
          >
            {showCat && (
              <motion.div layoutId="annie-mascot-hero" className="shrink-0 pl-1">
                <AnnieMascot size={34} state={disabled ? "thinking" : "idle"} moodOverride={mascotMood} />
              </motion.div>
            )}

            {/* Pills + Input stay in one flexible container so right-side action buttons NEVER wrap to row 2 */}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {activeCmd && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--a-inv)] px-2.5 py-1 font-mono text-[12px] font-extrabold text-[var(--a-on)]">
                  /{activeCmd}
                  <button
                    type="button"
                    aria-label={`Remove /${activeCmd} command`}
                    onClick={() => setActiveCmd(null)}
                    className="rounded-full p-0.5 hover:bg-[var(--a-bg)]/15"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              {activeTags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--a-mute)]/35 bg-[var(--a-bg)] px-2.5 py-1 font-mono text-[11.5px] font-bold text-[var(--a-ink)]"
                >
                  #{tag}
                  <button
                    type="button"
                    aria-label={`Remove #${tag} tag`}
                    onClick={() => setActiveTags((prev) => prev.filter((t) => t !== tag))}
                    className="rounded-full p-0.5 text-[var(--a-mute)] hover:text-[var(--a-ink)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}

              <input
                ref={inputRef}
                onPaste={(e) => {
                  const f = Array.from(e.clipboardData.files);
                  if (f.length) {
                    e.preventDefault();
                    addFiles(f);
                  }
                }}
                type="text"
                role="combobox"
                aria-haspopup="listbox"
                aria-expanded={Boolean(trigger)}
                aria-activedescendant={activeOptionId}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setMenuDismissed(false);
                  if (historyIdx !== -1) setHistoryIdx(-1);
                }}
                onKeyDown={handleKeyDown}
                placeholder={
                  activeCmd
                    ? `Details for /${activeCmd} (# to route)...`
                    : "Ask Annie... (/ commands · # tags)"
                }
                aria-label="Message Annie"
                disabled={disabled}
                className={`min-w-0 flex-1 bg-transparent text-[14px] text-[var(--a-ink)] placeholder-[var(--a-mute)] outline-none sm:text-[15px] ${
                  showCat || activeCmd || activeTags.length > 0 ? "pl-1" : "pl-2"
                }`}
              />
            </div>

            {/* Right-anchored action buttons (never wrap away from right edge) */}
            <div className="flex shrink-0 items-center gap-1">
            {!activeCmd && (
              <button
                type="button"
                disabled={disabled}
                aria-label="Open slash commands"
                title="Commands (/)"
                onClick={() => {
                  setMenuDismissed(false);
                  setText((cur) => (cur.startsWith("/") ? cur : `/${cur}`));
                  inputRef.current?.focus();
                }}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--a-mute)] transition hover:bg-[var(--a-inv)]/10 hover:text-[var(--a-ink)] active:scale-95 disabled:opacity-40 sm:h-9 sm:w-9"
              >
                <Slash className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              disabled={disabled}
              aria-label="Add context hashtag"
              title="Context & routing (#)"
              onClick={() => {
                setMenuDismissed(false);
                setText((cur) => (cur.endsWith("#") ? cur : cur ? `${cur.trimEnd()} #` : "#"));
                inputRef.current?.focus();
              }}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--a-mute)] transition hover:bg-[var(--a-inv)]/10 hover:text-[var(--a-ink)] active:scale-95 disabled:opacity-40 sm:h-9 sm:w-9"
            >
              <Hash className="h-4 w-4" />
            </button>

            {canRecordAudio && (
              <button
                type="button"
                onClick={() => void toggleVoice()}
                disabled={disabled}
                aria-label={listening ? "Stop voice input" : "Voice input"}
                title={listening ? "Stop voice input" : "Dictate message"}
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border transition disabled:opacity-40 sm:h-10 sm:w-10 ${
                  listening
                    ? "animate-pulse border-red-400/70 bg-red-500/20 text-red-300"
                    : "border-transparent text-[var(--a-mute)] hover:border-[var(--a-mute)]/25 hover:text-[var(--a-ink)]"
                }`}
              >
                {listening ? <MicOff className="h-[17px] w-[17px]" /> : <Mic className="h-[17px] w-[17px]" />}
              </button>
            )}
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Send message"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--a-inv)] text-[var(--a-on)] transition-transform duration-150 hover:scale-105 active:scale-95 disabled:opacity-40 sm:h-11 sm:w-11"
            >
              <ArrowRight className="h-[18px] w-[18px]" />
            </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
