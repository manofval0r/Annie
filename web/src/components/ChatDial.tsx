import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChatTurnAnchor } from "./ChatTickNav";

/**
 * The dial: every question is a notch on a wheel. Notches about the same subject share a colour and a name
 * (the server names them). Turn it, with a finger, the wheel, or the arrow keys, and the chat behind
 * follows, so you read while you turn. Long notches are things she did something about; short ones are
 * small talk. It has weight: let go and it rolls on, then settles into a notch.
 * Same design as the app (mockup `dial.js`).
 */
const R = 330;
const STEP = 7.2; // degrees between notches
const HUES = ["#8FB8FF", "#FFB08A", "#C9A7FF", "#6EE7B7", "#FDD663", "#FF9A8F"];

const rad = (d: number) => (d * Math.PI) / 180;
const pt = (a: number, r: number) => `${(Math.sin(rad(a)) * r).toFixed(1)} ${(R - Math.cos(rad(a)) * r).toFixed(1)}`;

export interface ChatDialProps {
  turns: ChatTurnAnchor[];
  activeId: string | null;
  /** Called as each notch passes the needle. `instant` is true while turning, so the chat does not glide. */
  onJump: (id: string, instant: boolean) => void;
}

export function ChatDial({ turns, activeId, onJump }: ChatDialProps) {
  const fromActive = Math.max(0, turns.findIndex((t) => t.id === activeId));
  const s = useRef({ at: fromActive, v: 0, goal: null as number | null, drag: null as null | { x: number; at: number; t: number; moved: boolean }, raf: 0, last: 0, said: -1 });
  const [, paint] = useState(0);
  const box = useRef<HTMLDivElement | null>(null);
  const reduced = useRef(typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const colour = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of turns) {
      const g = t.group ?? "General";
      if (!m.has(g)) m.set(g, g === "General" ? "#A8B0B8" : HUES[m.size % HUES.length]);
    }
    return m;
  }, [turns]);

  const end = turns.length - 1;
  const clampTo = useCallback((v: number) => Math.max(0, Math.min(end, v)), [end]);

  // Say which notch we are on, once per notch.
  const report = useCallback(
    (instant: boolean) => {
      const i = Math.round(clampTo(s.current.at));
      if (i !== s.current.said && turns[i]) {
        s.current.said = i;
        onJump(turns[i].id, instant);
        if (instant && navigator.vibrate) navigator.vibrate(turns[i].minor ? 3 : 6);
      }
    },
    [clampTo, onJump, turns],
  );

  const tick = useCallback(
    (t: number) => {
      const c = s.current;
      const dt = Math.min(0.04, (t - c.last) / 1000 || 0.016);
      c.last = t;
      if (!c.drag) {
        if (c.goal === null) {
          c.v *= Math.exp(-dt * 3.4);
          if (Math.abs(c.v) < 2.2) c.goal = clampTo(Math.round(c.at + c.v * 0.12));
        }
        if (c.goal !== null) c.v += ((c.goal - c.at) * 150 - c.v * 21) * dt; // a spring into the notch
        c.at += c.v * dt;
        if (c.goal !== null && Math.abs(c.goal - c.at) < 0.002 && Math.abs(c.v) < 0.02) {
          c.at = c.goal;
          c.v = 0;
          c.raf = 0;
          report(false);
          paint((n) => n + 1);
          return;
        }
      }
      report(true);
      paint((n) => n + 1);
      c.raf = requestAnimationFrame(tick);
    },
    [clampTo, report],
  );

  const wake = useCallback(() => {
    const c = s.current;
    if (!c.raf) {
      c.last = performance.now();
      c.raf = requestAnimationFrame(tick);
    }
  }, [tick]);

  const goTo = useCallback(
    (i: number) => {
      const c = s.current;
      c.goal = clampTo(i);
      if (reduced.current) {
        c.at = c.goal;
        c.v = 0;
        report(true);
        paint((n) => n + 1);
      } else wake();
    },
    [clampTo, report, wake],
  );

  // Follow the chat when it is scrolled by hand, but never fight a person who is turning the dial.
  useEffect(() => {
    const c = s.current;
    if (c.drag || c.raf || fromActive === Math.round(c.at)) return;
    c.at = fromActive;
    c.said = fromActive;
    paint((n) => n + 1);
  }, [fromActive]);

  useEffect(() => () => cancelAnimationFrame(s.current.raf), []);

  const perNotch = () => 40 * ((box.current?.clientWidth ?? 392) / 392);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    s.current.drag = { x: e.clientX, at: s.current.at, t: performance.now(), moved: false };
    s.current.v = 0;
    s.current.goal = null;
    wake();
  };
  const onMove = (e: React.PointerEvent) => {
    const c = s.current;
    if (!c.drag) return;
    if (Math.abs(e.clientX - c.drag.x) > 4) c.drag.moved = true;
    let to = c.drag.at + (c.drag.x - e.clientX) / perNotch();
    if (to < 0) to *= 0.35;
    if (to > end) to = end + (to - end) * 0.35;
    const now = performance.now();
    c.v = c.v * 0.6 + ((to - c.at) / Math.max(0.008, (now - c.drag.t) / 1000)) * 0.4;
    c.drag.t = now;
    c.at = to;
  };
  const onUp = (e: React.PointerEvent) => {
    const c = s.current;
    const d = c.drag;
    if (!d) return;
    c.drag = null;
    if (!d.moved && box.current) {
      const r = box.current.getBoundingClientRect();
      goTo(Math.round(c.at + (e.clientX - r.left - r.width / 2) / perNotch()));
    } else {
      c.v = performance.now() - d.t > 90 ? 0 : Math.max(-26, Math.min(26, c.v));
      wake();
    }
  };
  const onWheel = (e: React.WheelEvent) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!d) return;
    s.current.goal = null;
    s.current.at = clampTo(s.current.at + d / 90);
    s.current.v = 0;
    wake();
  };
  const onKey = (e: React.KeyboardEvent) => {
    const d = ({ ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -1e4, End: 1e4 } as Record<string, number>)[e.key];
    if (d) {
      e.preventDefault();
      goTo((s.current.goal ?? Math.round(s.current.at)) + d);
    }
  };

  if (turns.length === 0) return null;
  const at = s.current.at;
  const now = Math.max(0, Math.min(end, Math.round(at)));
  const cur = turns[now];
  const grp = cur.group ?? "General";
  const first = turns.findIndex((t) => (t.group ?? "General") === grp);
  let last = first;
  for (let i = first; i < turns.length && (turns[i].group ?? "General") === grp; i++) last = i;
  const inGroup = last - first + 1;
  const prev = turns[first - 1];
  const next = turns[last + 1];

  // Only what is near the needle is drawn.
  const lo = Math.max(0, Math.floor(at - 10));
  const hi = Math.min(end, Math.ceil(at + 10));
  const arcs: Array<{ g: string; a: number; b: number }> = [];
  for (let i = lo; i <= hi; i++) {
    const g = turns[i].group ?? "General";
    const p = arcs[arcs.length - 1];
    if (p && p.g === g) p.b = i;
    else arcs.push({ g, a: i, b: i });
  }

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label="Move through your messages"
      aria-valuemin={1}
      aria-valuemax={turns.length}
      aria-valuenow={now + 1}
      aria-valuetext={`${grp}: ${cur.prompt}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
      onKeyDown={onKey}
      className="relative mx-auto h-[200px] w-full max-w-[392px] cursor-grab touch-pan-y select-none outline-none active:cursor-grabbing focus-visible:[&_.needle]:drop-shadow-[0_0_3px_var(--a-ink)]"
    >
      <svg viewBox="-196 -16 392 112" className="absolute inset-x-0 top-0 w-full overflow-hidden" style={{ maskImage: "linear-gradient(90deg,transparent,#000 16%,#000 84%,transparent)", WebkitMaskImage: "linear-gradient(90deg,transparent,#000 16%,#000 84%,transparent)" }} aria-hidden="true">
        {arcs.map((g) => {
          const a = (g.a - 0.36 - at) * STEP;
          const b = (g.b + 0.36 - at) * STEP;
          return <path key={g.a} d={`M${pt(a, R + 2)}A${R + 2} ${R + 2} 0 0 1 ${pt(b, R + 2)}`} fill="none" stroke={colour.get(g.g)} strokeWidth={5} strokeLinecap="round" />;
        })}
        {turns.slice(lo, hi + 1).map((t, k) => {
          const i = lo + k;
          const a = (i - at) * STEP;
          const on = i === now;
          const len = on ? 44 : t.minor ? 25 : 40;
          return <path key={t.id} d={`M${pt(a, R - 12)}L${pt(a, R - len)}`} stroke={colour.get(t.group ?? "General")} strokeWidth={on ? 8 : t.minor ? 3 : 4} strokeLinecap="round" opacity={on ? 1 : t.minor ? 0.36 : 0.5} />;
        })}
        <g className="needle" fill="var(--a-ink)" shapeRendering="crispEdges">
          <rect x={-1} y={-14} width={2} height={13} />
          <path d="M-9 -14v-6h2v2h2v2h2v2zM9 -14v-6h-2v2h-2v2h-2v2z" transform="translate(0 6)" />
        </g>
      </svg>
      <div className="pointer-events-none absolute inset-x-12 top-[74px] text-center leading-tight">
        <div className="text-[15px] font-extrabold" style={{ color: colour.get(grp) }}>
          {grp}
          {inGroup > 1 ? `, ${now - first + 1} of ${inGroup}` : ""}
        </div>
        <div className="my-1 line-clamp-2 min-h-[2.2em] text-[22px] font-black leading-[1.1] tracking-[-0.03em] text-[var(--a-ink)]">{cur.prompt}</div>
        <div className="text-[14px] font-semibold text-[var(--a-mute)]">{cur.timestamp}</div>
      </div>
      {prev && (
        <button type="button" onClick={() => goTo(first - 1)} className="absolute bottom-0 left-0 min-h-[44px] px-3 text-left text-[14px] font-extrabold text-[var(--a-mute)] hover:text-[var(--a-ink)]">
          ‹ {prev.group ?? "General"}
        </button>
      )}
      {next && (
        <button type="button" onClick={() => goTo(last + 1)} className="absolute bottom-0 right-0 min-h-[44px] px-3 text-right text-[14px] font-extrabold text-[var(--a-mute)] hover:text-[var(--a-ink)]">
          {next.group ?? "General"} ›
        </button>
      )}
    </div>
  );
}
