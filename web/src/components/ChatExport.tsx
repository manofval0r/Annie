import { useEffect, useRef, useState } from "react";
import { Braces, FileText, Hash } from "lucide-react";

/** Copy and Export for the chat. The server writes every format, so the phone and the web match. */
export type ExportMode = "copy" | "export";
type Format = "txt" | "md" | "json";

const FORMATS: { id: Format; name: string; line: string; sample: string; Icon: typeof FileText }[] = [
  { id: "txt", name: "Plain text", line: "Reads anywhere", sample: "[20 Dec, 9:14] You: …", Icon: FileText },
  { id: "md", name: "Markdown", line: "Keeps headings and lists", sample: "**You** · 9:14", Icon: Hash },
  { id: "json", name: "JSON", line: "For other tools", sample: '{ "at": "…" }', Icon: Braces },
];

async function chat(format: Format) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const res = await fetch(`/api/chat/export?format=${format}&tz=${encodeURIComponent(tz)}`);
  if (!res.ok) throw new Error(res.status === 401 ? "Sign in to save this chat." : "Annie couldn't put the chat together. Try again.");
  const name = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(res.headers.get("content-disposition") ?? "")?.[1];
  return { text: await res.text(), name: name ? decodeURIComponent(name) : `annie-chat.${format}` };
}

export function ChatExport({ mode, onClose }: { mode: ExportMode | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState<Format | null>(null);
  const [said, setSaid] = useState("");

  useEffect(() => {
    setSaid("");
    if (mode) dialog.current?.showModal();
    else dialog.current?.close();
  }, [mode]);

  const pick = async (format: Format) => {
    setBusy(format);
    setSaid("");
    try {
      const { text, name } = await chat(format);
      if (mode === "copy") {
        await navigator.clipboard.writeText(text);
        setSaid("Copied, with the times.");
      } else {
        const file = new File([text], name, { type: format === "json" ? "application/json" : "text/plain" });
        // A phone gets its share sheet; a computer gets a download.
        const touch = window.matchMedia("(pointer: coarse)").matches;
        if (touch && navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: "Annie chat" });
        } else {
          const url = URL.createObjectURL(file);
          const a = document.createElement("a");
          a.href = url;
          a.download = name;
          a.click();
          URL.revokeObjectURL(url);
        }
        setSaid(`Saved ${name}`);
      }
    } catch (err) {
      // Closing the share sheet is not a failure.
      if ((err as Error).name !== "AbortError") setSaid((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
      aria-labelledby="chat-export-title"
      className="m-auto w-[min(94vw,680px)] rounded-[var(--a-r-card)] bg-[var(--a-bar)] p-0 text-[var(--a-ink)] backdrop:bg-black/55 max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none"
    >
      <div className="p-4 sm:p-5">
        <h2 id="chat-export-title" className="text-[24px] font-black tracking-tight">{mode === "copy" ? "Copy this chat" : "Export this chat"}</h2>
        <p className="mt-0.5 text-[14px] font-semibold text-[var(--a-mute)]">Every message has its date and time.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {/* JSON is for files; copying offers the two you would paste. */}
          {FORMATS.filter((f) => mode !== "copy" || f.id !== "json").map(({ id, name, line, sample, Icon }) => (
            <button
              key={id}
              type="button"
              disabled={busy !== null}
              onClick={() => void pick(id)}
              className="flex items-center gap-3 rounded-[var(--a-r-card)] bg-[var(--a-card)] p-3.5 text-left transition-transform hover:-translate-y-0.5 disabled:opacity-60 sm:flex-col sm:items-start"
            >
              <Icon className="h-7 w-7 shrink-0" strokeWidth={2.1} />
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-extrabold">{busy === id ? "Getting it…" : name}</span>
                <span className="block text-[13px] font-semibold text-[var(--a-mute)]">{line}</span>
                <code className="mt-2 block truncate rounded-[10px] bg-[var(--a-ink)]/8 px-2 py-1 text-[12px]">{sample}</code>
              </span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3">
          <p role="status" className="min-h-[20px] flex-1 text-[14px] font-extrabold">{said}</p>
          <button type="button" onClick={onClose} className="min-h-[var(--a-hit)] rounded-full border border-[var(--a-edge)] px-5 text-[14px] font-extrabold">Done</button>
        </div>
      </div>
    </dialog>
  );
}
