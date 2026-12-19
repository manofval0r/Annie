import { useEffect, useRef, useState } from "react";

/** Asked once after signing in: what Annie should call you. */
export function NameAsk({ userId, suggestion, onSaved }: { userId: string; suggestion: string; onSaved: (name: string) => void }) {
  const seenKey = `annie-named:${userId}`;
  const [open, setOpen] = useState(() => !localStorage.getItem(seenKey));
  const [name, setName] = useState(suggestion);
  const [problem, setProblem] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) dialog.current?.showModal(); }, [open]);

  const close = () => {
    localStorage.setItem(seenKey, "1");
    setOpen(false);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/me/name", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) }).catch(() => null);
    const body = res ? await res.json().catch(() => null) : null;
    if (!res?.ok) return setProblem(body?.error ?? "Couldn't reach Annie. Try again.");
    onSaved(body.callMe);
    close();
  };

  if (!open) return null;
  return (
    <dialog ref={dialog} onClose={close} className="m-auto w-[min(92vw,420px)] rounded-[var(--a-r-card)] bg-[var(--a-card)] p-6 text-center text-[var(--a-ink)] backdrop:bg-black/60">
      <form onSubmit={save}>
        <h2 className="text-[26px] font-black leading-tight">What should I call you?</h2>
        <input autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} aria-label="Your name or nickname" placeholder="Your name or nickname" className="mt-5 min-h-[52px] w-full rounded-full border border-[var(--a-edge)] bg-transparent px-5 text-center text-[17px] font-bold" />
        <p role="status" className="mt-2 min-h-[20px] text-[14px] font-bold">{problem}</p>
        <button type="submit" disabled={!name.trim()} className="min-h-[52px] w-full rounded-full bg-[var(--a-inv)] text-[15px] font-extrabold text-[var(--a-on)] disabled:opacity-50">That's me</button>
        <button type="button" onClick={close} className="mt-1 min-h-[var(--a-hit)] w-full text-[14px] font-extrabold text-[var(--a-mute)]">Skip for now</button>
      </form>
    </dialog>
  );
}
