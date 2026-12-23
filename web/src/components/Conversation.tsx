import { useCallback, useEffect, useRef, useState } from "react";
import { CatEyes } from "./CatBadge";
import { isSpokenYes, spoken } from "./spoken";

/** Annie's newest answer, and whether something in it waits for a yes. */
export interface Reply { id: string; text: string; needsTap: boolean }
type Talk = "off" | "listen" | "think" | "speak" | "tap";
type Rec = { continuous: boolean; interimResults: boolean; lang: string; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null; onerror: ((e: { error?: string }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; abort: () => void };

const recognizer = (): (new () => Rec) | undefined => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const canConverse = () => typeof window !== "undefined" && Boolean(recognizer()) && "speechSynthesis" in window;

/**
 * Listen, send, say the answer, listen again. It listens for one thing at a time and stops on silence.
 * Whatever waits for a yes stops it: that is always a tap, never a voice, so nothing said in the room
 * can send an email, pay, delete or sign in.
 */
export function useConversation({ busy, reply, onSend }: { busy: boolean; reply: Reply | null; onSend: (text: string) => void }) {
  const [talk, setTalk] = useState<Talk>("off");
  const [heard, setHeard] = useState("");
  const [note, setNote] = useState("");
  const now = useRef<Talk>("off");
  const rec = useRef<Rec | null>(null);
  const asked = useRef<string | null>(null);
  const turn = useRef(0);
  const latest = useRef({ reply, onSend });
  latest.current = { reply, onSend };
  const go = (t: Talk) => { now.current = t; setTalk(t); };

  const stop = useCallback((why = "") => {
    turn.current++;
    rec.current?.abort();
    rec.current = null;
    window.speechSynthesis?.cancel();
    setHeard("");
    setNote(why);
    go("off");
  }, []);

  /** A yes was said, not tapped: it goes nowhere, and she says why. */
  const refuse = useCallback(() => {
    const mine = ++turn.current;
    setHeard("");
    go("speak");
    const u = new SpeechSynthesisUtterance("I can't take a yes by voice. Tap it on the screen.");
    u.lang = navigator.language || "en-US";
    u.onend = u.onerror = () => { if (turn.current === mine) go("tap"); };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }, []);

  const listen = useCallback(() => {
    const Ctor = recognizer();
    if (!Ctor) return stop();
    const mine = ++turn.current;
    window.speechSynthesis.cancel();
    rec.current?.abort();
    const r = new Ctor();
    rec.current = r;
    let words = "", failed = "";
    r.continuous = false;
    r.interimResults = true;
    r.lang = navigator.language || "en-US";
    r.onresult = (e) => { if (turn.current === mine) { words = Array.from(e.results).map((x) => x[0]?.transcript ?? "").join(""); setHeard(words); } };
    r.onerror = (e) => { failed = e.error ?? "error"; };
    r.onend = () => {
      if (turn.current !== mine) return;
      const said = words.trim();
      if (said && isSpokenYes(said, Boolean(latest.current.reply?.needsTap))) refuse();
      else if (said) {
        asked.current = latest.current.reply?.id ?? null;
        go("think");
        latest.current.onSend(said);
      } else stop(failed === "not-allowed" || failed === "service-not-allowed" ? "Your browser isn't letting Annie hear. Allow the microphone in the address bar." : failed === "network" ? "Listening needs a connection in this browser." : "Annie stopped listening. Tap the microphone to talk again.");
    };
    setHeard("");
    setNote("");
    go("listen");
    try { r.start(); } catch { stop("Annie couldn't start listening. Try again."); }
  }, [stop, refuse]);

  // Her answer is in: she says it, then listens again, or waits for the tap.
  useEffect(() => {
    if (talk !== "think" || busy || !reply || reply.id === asked.current) return;
    const mine = ++turn.current;
    const after = () => { if (turn.current === mine) { if (reply.needsTap) go("tap"); else listen(); } };
    const lines = spoken(reply.text);
    if (reply.needsTap) lines.push("I need you to tap yes or no for that.");
    go("speak");
    if (!lines.length) return after();
    window.speechSynthesis.cancel();
    lines.forEach((l, i) => {
      const u = new SpeechSynthesisUtterance(l);
      u.lang = navigator.language || "en-US";
      if (i === lines.length - 1) { u.onend = after; u.onerror = after; }
      window.speechSynthesis.speak(u);
    });
  }, [talk, busy, reply, listen]);

  // The tap that was asked for has been made, and she has answered it: carry on.
  const waitingOn = useRef<string | null>(null);
  useEffect(() => {
    if (talk !== "tap") { waitingOn.current = null; return; }
    waitingOn.current ??= reply?.id ?? "";
    if (!busy && reply && reply.id !== waitingOn.current && !reply.needsTap) { asked.current = waitingOn.current; go("think"); }
  }, [talk, busy, reply]);

  // Another tab or a locked phone: silent.
  useEffect(() => {
    const away = () => { if (document.hidden && now.current !== "off") stop(); };
    document.addEventListener("visibilitychange", away);
    return () => { document.removeEventListener("visibilitychange", away); stop(); };
  }, [stop]);

  const poke = () => {
    if (now.current === "listen") rec.current?.stop();
    else if (now.current === "tap") listen();
    else if (now.current === "speak") { window.speechSynthesis.cancel(); turn.current++; if (latest.current.reply?.needsTap) go("tap"); else listen(); }
  };
  return { talk, heard, note, start: listen, stop, poke };
}

const button = "min-h-[44px] shrink-0 rounded-full border border-[var(--a-edge)] px-[18px] text-[14px] font-extrabold";

/** What is happening while talking, above the message box: her eyes, the words, and a way out. */
export function VoiceBar({ dictating, c, onConverse, onStopDictating }: { dictating: boolean; c: ReturnType<typeof useConversation>; onConverse: () => void; onStopDictating: () => void }) {
  if (c.talk === "off" && !dictating) return c.note ? <p role="status" className="pointer-events-auto mb-2 px-3 text-[13px] font-bold text-[var(--a-mute)]">{c.note}</p> : null;
  const [eyes, title, line] = ({
    off: ["watch", "Listening", "It goes in the box, for you to send"],
    listen: ["watch", "Listening", c.heard || "Say it, then pause"],
    think: ["busy", "Thinking", c.heard],
    speak: ["ok", "Speaking", "Tap here to interrupt"],
    tap: ["wait", "Your tap, please", "Yes and no are always a tap. Tap here to keep talking"],
  } as const)[c.talk];
  return (
    <div data-ledge className="pointer-events-auto mb-2 rounded-[var(--a-r-card)] bg-[var(--a-card)] p-3.5 text-[var(--a-ink)] shadow-xl ring-1 ring-[var(--a-line)]">
      <div className="flex items-center gap-3">
        <button type="button" onClick={c.talk === "off" ? onStopDictating : c.poke} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="grid h-8 w-[46px] shrink-0 place-items-center rounded-[4px] bg-[var(--a-line)]"><CatEyes state={eyes} /></span>
          <span className="min-w-0" aria-live="polite">
            <b className="block text-[16px] font-extrabold leading-tight">{title}</b>
            <span className="line-clamp-3 text-[14px] font-semibold leading-snug text-[var(--a-mute)]">{line}</span>
          </span>
        </button>
        <button type="button" onClick={() => (c.talk === "off" ? onStopDictating() : c.stop())} className={button}>Stop</button>
      </div>
      {c.talk === "off" && canConverse() && <button type="button" onClick={onConverse} className={`${button} mt-2.5`}>Have a conversation instead</button>}
    </div>
  );
}
