import { useEffect, useRef, useState } from "react";
import { StateList } from "./AboutMe";
import { loadAbout, saveAbout, saveName, setWelcomed, welcomed } from "./profile";

interface WelcomeProps {
  me: { userId: string; authenticated: boolean; callMe?: string | null; suggestedName?: string | null };
  onNamed: (name: string) => void;
  onGoogle: () => void;
}

/** The web's whole welcome: a name and a state over the chat, once, and every part of it can be skipped. Settings has both. */
export function Welcome({ me, onNamed, onGoogle }: WelcomeProps) {
  const [open, setOpen] = useState(() => !me.callMe && !welcomed(localStorage, me.userId));
  const [name, setName] = useState(me.suggestedName ?? "");
  const [state, setState] = useState("");
  const [asksState, setAsksState] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    void loadAbout().then((a) => { setAsksState(a?.state !== undefined); setState((s) => s || a?.state || ""); });
  }, [open]);

  const close = () => { setWelcomed(localStorage); setOpen(false); };
  const save = async (then?: () => void) => {
    setBusy(true);
    const failed = (name.trim() && (await saveName(name))) || (asksState && state.trim() && (await saveAbout({ state })));
    setBusy(false);
    if (failed) return setProblem(failed);
    if (name.trim()) onNamed(name.trim());
    close();
    then?.();
  };

  if (!open) return null;
  const box = "mt-1.5 min-h-[52px] w-full rounded-full border border-[var(--a-edge)] bg-transparent px-5 text-[17px] font-bold";
  const label = "mt-4 block text-left text-[14px] font-extrabold";
  return (
    <dialog ref={dialog} onClose={close} aria-labelledby="welcome-title" className="m-auto w-[min(92vw,420px)] rounded-[var(--a-r-card)] bg-[var(--a-card)] p-6 text-center text-[var(--a-ink)] backdrop:bg-black/60">
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {/* Takes the focus, so a phone's keyboard does not cover the step as it opens. */}
        <h2 id="welcome-title" tabIndex={-1} autoFocus className="text-[26px] font-black leading-tight outline-none">Hi, I’m Annie</h2>
        <p className="mt-1 text-[15px] font-semibold text-[var(--a-mute)]">You can change this in Settings.</p>
        <label className={label}>What should I call you?
          <input value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)} placeholder="Name or nickname" className={box} />
        </label>
        {asksState && (
          <label className={label}>Which state are you in?
            <input value={state} maxLength={60} list="annie-states" autoComplete="address-level1" onChange={(e) => setState(e.target.value)} placeholder="For example, Lagos" className={box} />
          </label>
        )}
        <StateList />
        <p role="alert" className="mt-2 min-h-[20px] text-[14px] font-bold text-[var(--a-err)]">{problem}</p>
        <button type="submit" disabled={busy || !(name.trim() || state.trim())} className="min-h-[52px] w-full rounded-full bg-[var(--a-inv)] text-[15px] font-extrabold text-[var(--a-on)] disabled:opacity-50">Start chatting</button>
        {!me.authenticated && (
          <button type="button" disabled={busy} onClick={() => void save(onGoogle)} className="mt-2 min-h-[52px] w-full rounded-full border border-[var(--a-edge)] text-[15px] font-extrabold disabled:opacity-50">Continue with Google</button>
        )}
        <button type="button" onClick={close} className="mt-1 min-h-[var(--a-hit)] w-full text-[14px] font-extrabold text-[var(--a-mute)]">Skip</button>
        <p className="mt-1 text-[13px] font-semibold text-[var(--a-mute)]">
          Annie is an AI and can be wrong. By using her you confirm you’re 18 or over and accept the <a className="underline" href="/terms" target="_blank" rel="noreferrer">terms</a> and <a className="underline" href="/privacy" target="_blank" rel="noreferrer">privacy policy</a>.
        </p>
      </form>
    </dialog>
  );
}
