import { Fragment, useEffect, useMemo, useRef, useState } from "react";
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
  ScrollText, Search,
  ShieldAlert,
  ChevronDown,
  Sparkles,
  Pause,
  SunMoon,
  Target,
  Undo2,
  Users,
  X,
} from "lucide-react";
import { AnnieMascot } from "./AnnieMascot";
import { VoiceBar, useConversation, type Reply } from "./Conversation";
import { AttachButton, Chips, accept, type Pick } from "./AttachTray";
import {
  addTag,
  BUILTIN_COMMANDS,
  BUILTIN_TAGS,
  hashMenu,
  keepTaken,
  parseServerList,
  slashMenu,
  tagTone,
  willDo,
  type Cmd,
  type Row,
  type Tag,
} from "./composerMenu";
import { setLook } from "../theme";

const ICONS: Record<string, typeof Sparkles> = {
  brief: Sparkles, remind: Bell, automate: Repeat, autopilot: Radar, quiet: Moon, mail: Mail, cal: Calendar,
  "ask-friend": Users, watch: Radar, browse: Globe, subs: CreditCard, remember: Bookmark, rule: ScrollText, recall: Search,
  cat: Cat, clean: Eraser, stop: ShieldAlert, focus: Target, pause: Pause, undo: Undo2, look: SunMoon,
};
const GROUP_TONE: Record<string, string> = { Today: "home", "Get done": "work", Memory: "fam", "Control Annie": "mute" };
const TONE_VAR: Record<string, string> = {
  err: "var(--a-err)", work: "var(--a-work)", home: "var(--a-home)", fam: "var(--a-fam)", mute: "var(--a-mute)",
};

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
  /** Her newest answer, for when you are talking rather than typing. */
  reply?: Reply | null;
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
  reply = null,
}: FloatingComposerProps) {
  const [text, setText] = useState("");
  const [activeCmd, setActiveCmd] = useState<string | null>(null);
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [savedDraft, setSavedDraft] = useState("");
  const [listening, setListening] = useState(false);
  const talking = useConversation({ busy: Boolean(disabled), reply, onSend: (t) => void onSend(t) });
  const [menuDismissed, setMenuDismissed] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [serverList, setServerList] = useState<{ cmds: Cmd[]; tags: Tag[] } | null>(null);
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

  // The shortcut list comes from the server when it can; the built-in one is the same list, so nothing waits on it.
  useEffect(() => {
    let live = true;
    fetch("/api/commands")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const l = parseServerList(j);
        if (live && l) setServerList(l);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const cmds = serverList?.cmds ?? BUILTIN_COMMANDS;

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

  const allTags = serverList?.tags ?? BUILTIN_TAGS;
  const chosen = cmds.find((c) => c.command === activeCmd) ?? null;
  const will = willDo(chosen, activeTags.flatMap((n) => allTags.filter((t) => t.tag === n)));

  const menu = useMemo(() => {
    if (!trigger) return null;
    return trigger.mode === "slash"
      ? slashMenu(cmds, trigger.query, expanded)
      : hashMenu(allTags, activeTags, trigger.query, chosen);
  }, [trigger, cmds, allTags, activeTags, expanded, chosen]);
  const rows: Row[] = menu?.rows ?? [];

  useEffect(() => {
    setSelectedIdx(0);
    setExpanded(false);
  }, [trigger?.mode, trigger?.query]);

  const finalText = (cmd: string | null, tags: string[], body: string) =>
    [cmd ? `/${cmd}` : "", tags.map((t) => `#${t}`).join(" "), body.trim()].filter(Boolean).join(" ");

  const selectSlash = (c: Cmd) => {
    setMenuDismissed(false);
    if ((c.runsNow || c.screenAction) && picks.length === 0) {
      // Nothing to fill in: it runs straight away.
      const out = finalText(c.command, activeTags, "");
      setText("");
      setActiveCmd(null);
      setActiveTags([]);
      void onSend(out);
      return;
    }
    setActiveCmd(c.command);
    setActiveTags((prev) => keepTaken(prev, c, allTags));
    setText("");
    inputRef.current?.focus();
  };

  const selectHash = (tag: string) => {
    if (!trigger) return;
    const info = allTags.find((t) => t.tag === tag);
    if (info) setActiveTags((prev) => addTag(prev, info, allTags));
    const before = text.slice(0, trigger.tokenStart).replace(/\s+$/, "");
    setText(before ? `${before} ` : "");
    setMenuDismissed(false);
    inputRef.current?.focus();
  };

  const pickRow = (r: Row | undefined) => {
    if (!r) return;
    if (r.kind === "more") setExpanded(true);
    else if (r.kind === "cmd") selectSlash(r.cmd);
    else selectHash(r.tag.tag);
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
    // Never submit while the `/` or `#` menu is open: Enter picks the highlighted row instead.
    if (trigger && rows.length > 0) {
      pickRow(rows[selectedIdx] ?? rows[0]);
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
    // The look belongs to this device, so it is changed here and nothing is sent.
    const look = clean.match(/^\/look (light|dark|system)$/i);
    if (look) {
      setLook(look[1].toLowerCase() as "light" | "dark" | "system");
      return;
    }
    await onSend(clean);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // 1. Floating `/` or `#` search modal keyboard navigation (Enter/Tab selects instead of submitting)
    if (trigger && rows.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => (i + 1) % rows.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => (i - 1 + rows.length) % rows.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pickRow(rows[selectedIdx] ?? rows[0]);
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
  const activeOptionId = trigger && rows[selectedIdx] ? `composer-opt-${selectedIdx}` : undefined;

  return (
    <div className="pointer-events-none fixed bottom-[calc(3.6rem+env(safe-area-inset-bottom))] left-0 right-0 z-20 flex flex-col items-center bg-gradient-to-t from-[var(--a-bg)] via-[var(--a-bg)]/95 to-transparent px-4 pb-3 pt-8 sm:px-6 sm:pr-14 md:bottom-0 md:left-60 md:pb-6">
      <div className="relative w-full max-w-5xl">
        {/* Shortcuts (/) and tags (#): they open only when you type the character. No buttons. */}
        {trigger && menu && (
          <div
            id="composer-menu"
            role="listbox"
            aria-label={trigger.mode === "slash" ? "Shortcuts" : "Tags"}
            className={`annie-scroll pointer-events-auto mb-2.5 ${trigger.mode === "hash" ? "max-h-[min(540px,66vh)] md:max-h-[min(620px,74vh)]" : "max-h-[min(420px,56vh)]"} overflow-y-auto rounded-[18px] border border-[var(--a-line)] bg-[var(--a-bar)] p-1.5 shadow-2xl`}
          >
            <div className="px-3 pb-1 pt-2 text-[13px] font-bold text-[var(--a-mute)]">
              <b className="mr-1.5 text-[var(--a-ink)]">{trigger.mode === "slash" ? "/" : "#"}</b>
              {menu.title}
            </div>
            {rows.length === 0 ? (
              <div className="px-3 pb-3 pt-1 text-[14px] text-[var(--a-mute)]">
                {trigger.mode === "hash" && chosen && !chosen.takes.length
                  ? `/${chosen.command} takes no tags. It just does it.`
                  : `No ${trigger.mode === "slash" ? "command" : "tag"} called “${trigger.query}”. Keep typing to ask Annie directly.`}
              </div>
            ) : trigger.mode === "hash" ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5 px-1.5 pb-1">
                  {rows.map((row, idx) => {
                    if (row.kind !== "tag") return null;
                    const col = TONE_VAR[tagTone(row.tag)];
                    const head = menu.heads.get(idx);
                    return (
                      <Fragment key={row.tag.tag}>
                        {head && <div className="w-full px-1.5 pt-2 text-[13px] font-bold text-[var(--a-mute)]">{head}</div>}
                        <button
                          id={`composer-opt-${idx}`}
                          type="button"
                          role="option"
                          aria-selected={idx === selectedIdx}
                          title={row.tag.description}
                          onPointerDown={(e) => e.preventDefault()}
                          onMouseEnter={() => setSelectedIdx(idx)}
                          onClick={() => pickRow(row)}
                          className="min-h-[40px] rounded-full px-3.5 text-[14.5px] font-extrabold"
                          style={{
                            color: col,
                            boxShadow: idx === selectedIdx ? `inset 0 0 0 2px ${col}` : undefined,
                          }}
                        >
                          #{row.tag.tag}
                        </button>
                      </Fragment>
                    );
                  })}
                </div>
                <div className="sticky -bottom-1.5 border-t border-[var(--a-line)] bg-[var(--a-bar)] px-3 py-2 text-[14px] font-bold text-[var(--a-ink)]">
                  {rows[selectedIdx]?.kind === "tag" ? (rows[selectedIdx] as Extract<Row, { kind: "tag" }>).tag.description : ""}
                </div>
              </>
            ) : (
              rows.map((row, idx) => {
                const isSel = idx === selectedIdx;
                const head = menu.heads.get(idx);
                const headEl = head ? (
                  <div key={`h-${head}`} className="px-3 pb-1 pt-3 text-[13px] font-bold text-[var(--a-mute)]">
                    {head}
                  </div>
                ) : null;
                if (row.kind === "more") {
                  return (
                    <button
                      key="more"
                      id={`composer-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      onPointerDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => setExpanded(true)}
                      className={`flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-[10px] text-[14px] font-bold text-[var(--a-mute)] ${isSel ? "bg-[var(--a-mod)]" : ""}`}
                    >
                      {row.count} more commands
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  );
                }
                const isCmd = row.kind === "cmd";
                const name = isCmd ? `/${row.cmd.command}` : row.tag.tag;
                const desc = isCmd ? row.cmd.description : row.tag.description;
                const tone = isCmd ? GROUP_TONE[row.cmd.group] ?? "work" : tagTone(row.tag);
                const Icon = isCmd ? ICONS[row.cmd.command] ?? Sparkles : Hash;
                const arg = isCmd ? row.cmd.args : null;
                return (
                  <div key={name}>
                    {headEl}
                    <button
                      id={`composer-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      onPointerDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => pickRow(row)}
                      className={`flex min-h-[56px] w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-left ${isSel ? "bg-[var(--a-mod)] ring-1 ring-[var(--a-edge)]" : ""}`}
                    >
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center"
                        style={{ color: TONE_VAR[tone] }}
                      >
                        <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-extrabold text-[var(--a-ink)]">{name}</span>
                        <span className="block truncate text-[13.5px] text-[var(--a-mute)]">{desc}</span>
                      </span>
                      {isCmd && !arg && row.cmd.runsNow && (
                        <span className="shrink-0 pr-1 text-[12px] font-bold text-[var(--a-mute)]">runs now</span>
                      )}
                    </button>
                  </div>
                );
              })
            )}
            <div className="hidden items-center gap-3 border-t border-[var(--a-line)] px-3 pb-1.5 pt-2 text-[12px] text-[var(--a-mute)] md:flex">
              <span><kbd className="font-bold">↑ ↓</kbd> choose</span>
              <span><kbd className="font-bold">Enter</kbd> pick</span>
              <span><kbd className="font-bold">Esc</kbd> close</span>
            </div>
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

        <VoiceBar
          dictating={listening}
          c={talking}
          onStopDictating={() => void toggleVoice()}
          onConverse={() => {
            // What was dictated so far stays in the box; the conversation starts fresh.
            if (recRef.current) recRef.current.onend = null;
            recRef.current?.stop();
            setListening(false);
            talking.start();
          }}
        />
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
            data-cat-dock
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
                <span className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-[10px] bg-[var(--a-inv)] py-1 pl-3 pr-1.5 text-[13px] font-extrabold text-[var(--a-on)]">
                  /{activeCmd}
                  <button
                    type="button"
                    aria-label={`Remove /${activeCmd}`}
                    onClick={() => setActiveCmd(null)}
                    className="grid h-6 w-6 place-items-center rounded-full hover:bg-[var(--a-bg)]/15"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}

              {activeTags.map((tag) => {
                const info = allTags.find((t) => t.tag === tag);
                const col = TONE_VAR[tagTone({ tag, family: info?.family ?? "" })];
                return (
                  <span
                    key={tag}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full py-1 pl-3 pr-1.5 text-[13px] font-extrabold"
                    style={{ background: `color-mix(in srgb, ${col} 18%, transparent)`, color: col }}
                  >
                    #{tag}
                    <button
                      type="button"
                      aria-label={`Remove #${tag}`}
                      onClick={() => setActiveTags((prev) => prev.filter((t) => t !== tag))}
                      className="grid h-6 w-6 place-items-center rounded-full hover:bg-[var(--a-inv)]/10"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                );
              })}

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
                aria-controls="composer-menu"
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
                    ? cmds.find((c) => c.command === activeCmd)?.args ?? "Add details…"
                    : "Ask Annie, or type /"
                }
                aria-label="Message Annie"
                disabled={disabled}
                className={`min-w-[7rem] flex-1 bg-transparent text-[14px] text-[var(--a-ink)] placeholder-[var(--a-mute)] outline-none sm:text-[15px] ${
                  showCat || activeCmd || activeTags.length > 0 ? "pl-1" : "pl-2"
                }`}
              />
            </div>

            {/* Right-anchored action buttons (never wrap away from right edge) */}
            <div className="flex shrink-0 items-center gap-1">
            {canRecordAudio && talking.talk === "off" && (!canSend || listening) && (
              <button
                type="button"
                onClick={() => void toggleVoice()}
                disabled={disabled}
                aria-label={listening ? "Stop voice input" : "Talk to Annie"}
                title={listening ? "Stop" : "Talk to Annie"}
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition disabled:opacity-40 sm:h-11 sm:w-11 ${
                  listening
                    ? "animate-pulse bg-[var(--a-err)]/20 text-[var(--a-err)]"
                    : "bg-[var(--a-mod)] text-[var(--a-mute)] hover:text-[var(--a-ink)]"
                }`}
              >
                {listening ? <MicOff className="h-[18px] w-[18px]" /> : <Mic className="h-[18px] w-[18px]" />}
              </button>
            )}
            <button
              type="submit"
              hidden={canRecordAudio && (talking.talk !== "off" || !canSend || listening)}
              disabled={!canSend}
              aria-label="Send message"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--a-inv)] text-[var(--a-on)] transition-transform duration-150 hover:scale-105 active:scale-95 disabled:opacity-40 sm:h-11 sm:w-11"
            >
              <ArrowRight className="h-[18px] w-[18px]" />
            </button>
            </div>
          </form>
        </div>
        {will && (
          <p aria-live="polite" className="pointer-events-auto mt-1.5 px-3 text-[13px] font-bold leading-snug text-[var(--a-mute)]">
            {will}
          </p>
        )}
      </div>
    </div>
  );
}
