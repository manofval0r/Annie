import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Paperclip } from "lucide-react";
import { AnnieMascot } from "./AnnieMascot";

interface FloatingComposerProps {
  onSend: (text: string) => Promise<void>;
  onAttachFile: (file: File) => Promise<void>;
  disabled?: boolean;
  draft?: string;
  onDraftConsumed?: () => void;
  showCat?: boolean;
  statusLabel?: string;
  inputHistory?: string[];
}

export function FloatingComposer({
  onSend,
  onAttachFile,
  disabled,
  draft,
  onDraftConsumed,
  showCat = false,
  statusLabel,
  inputHistory = [],
}: FloatingComposerProps) {
  const [text, setText] = useState("");
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [savedDraft, setSavedDraft] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (draft) {
      setText(draft);
      setHistoryIdx(-1);
      onDraftConsumed?.();
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [draft, onDraftConsumed]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || disabled) return;
    setText("");
    setHistoryIdx(-1);
    setSavedDraft("");
    await onSend(clean);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (inputHistory.length === 0) return;
    if (e.key === "ArrowUp") {
      // Only step into history if input is empty or already browsing history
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

  return (
    <div className="pointer-events-none fixed bottom-[calc(3.6rem+env(safe-area-inset-bottom))] left-0 right-0 z-20 flex flex-col items-center bg-gradient-to-t from-[#0D0E11] via-[#0D0E11]/95 to-transparent px-4 pb-3 pt-8 sm:px-6 sm:pr-14 md:bottom-0 md:left-60 md:pb-6">
      <div className="w-full max-w-5xl">
        {/* Dynamic live progress status right above the composer when Annie is working */}
        <AnimatePresence>
          {disabled && statusLabel && (
            <motion.div
              key="composer-status"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.16 }}
              className="mb-2 flex items-center gap-2 pl-2 text-[12.5px] font-bold text-[#D6DCE2]"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#F4F6F8]" />
              <span>{statusLabel}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex w-full items-center gap-2.5">
          <input
            ref={fileRef}
            type="file"
            hidden
            accept=".pdf,.txt,.eml,.json,.ics"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                e.target.value = "";
                void onAttachFile(f);
              }
            }}
          />

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={disabled}
            aria-label="Attach file or notice"
            title="Attach notice or file"
            className="pointer-events-auto grid h-12 w-12 shrink-0 place-items-center rounded-full border border-[#A8B0B8]/30 bg-[#1A1C20] text-[#D6DCE2] shadow-xl transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#F4F6F8] hover:text-[#F4F6F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8] active:scale-95 disabled:opacity-50"
          >
            <Paperclip className="h-[19px] w-[19px]" />
          </button>

          <form
            onSubmit={handleSubmit}
            className="pointer-events-auto flex flex-1 items-center gap-2 rounded-full border border-[#A8B0B8]/30 bg-[#1A1C20]/95 py-1.5 pl-2.5 pr-1.5 shadow-2xl backdrop-blur-md transition-colors focus-within:border-[#F4F6F8]"
          >
            {/* Annie pixel cat jumps smoothly into the input bar when chat is active & thinks right here! */}
            {showCat && (
              <motion.div layoutId="annie-mascot-hero" className="shrink-0 pl-1">
                <AnnieMascot size={34} state={disabled ? "thinking" : "idle"} />
              </motion.div>
            )}
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (historyIdx !== -1) setHistoryIdx(-1);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Ask Annie to handle something... (↑/↓ for history)"
              aria-label="Message Annie"
              disabled={disabled}
              className={`min-w-0 flex-1 bg-transparent text-[15px] text-[#F4F6F8] placeholder-[#A8B0B8] outline-none ${
                showCat ? "pl-1" : "pl-2.5"
              }`}
            />
            <button
              type="submit"
              disabled={disabled || !text.trim()}
              aria-label="Send message"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#F4F6F8] text-[#0D0E11] transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8] active:scale-95 disabled:opacity-40"
            >
              <ArrowRight className="h-[18px] w-[18px]" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
