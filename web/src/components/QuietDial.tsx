import { useRef } from "react";

/**
 * Quiet hours, drawn as a night. The bar runs from noon to noon so that a night is one piece, and the two
 * knobs are a moon (when it gets quiet) and a sun (when it ends). Drag a knob, or focus it and use the
 * arrow keys. Whole hours only, because the server keeps whole hours.
 * Same design as the app's Settings (mockup `settings.js`).
 */
interface QuietDialProps {
  start: number;
  end: number;
  enabled: boolean;
  onChange: (start: number, end: number) => void;
}

/** 0 to 1 along the bar, with noon at the left edge. */
const slot = (h: number) => (((h % 24) + 12) % 24);
const hourOf = (s: number) => (s + 12) % 24;

export const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

export function QuietDial({ start, end, enabled, onChange }: QuietDialProps) {
  const bar = useRef<HTMLDivElement | null>(null);
  const a = slot(start);
  const b = slot(end);

  const move = (which: 0 | 1, s: number) => {
    const other = which === 0 ? b : a;
    // Keep the start before the end and at least one hour apart.
    const t = which === 0 ? Math.max(0, Math.min(other - 1, s)) : Math.max(other + 1, Math.min(24, s));
    const h = hourOf(t % 24);
    if (which === 0 && h !== start) onChange(h, end);
    if (which === 1 && h !== end) onChange(start, h);
  };
  const fromPointer = (which: 0 | 1, x: number) => {
    const r = bar.current?.getBoundingClientRect();
    if (r) move(which, Math.round(((x - r.left) / r.width) * 24));
  };

  const knob = (which: 0 | 1) => {
    const s = which === 0 ? a : b;
    return (
      <button
        type="button"
        role="slider"
        aria-label={which === 0 ? "Quiet from" : "Quiet until"}
        aria-valuemin={0}
        aria-valuemax={23}
        aria-valuenow={which === 0 ? start : end}
        aria-valuetext={hourLabel(which === 0 ? start : end)}
        disabled={!enabled}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(which, e.clientX);
        }}
        onKeyDown={(e) => {
          const d = ({ ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 } as Record<string, number>)[e.key];
          if (d) {
            e.preventDefault();
            move(which, s + d);
          }
        }}
        className="absolute top-1 grid h-12 w-12 -translate-x-1/2 cursor-grab touch-none place-items-center rounded-full bg-[var(--a-inv)] shadow-[0_2px_10px_rgba(0,0,0,.4)] transition-[left] duration-150 active:cursor-grabbing disabled:cursor-default"
        style={{ left: `${(s / 24) * 100}%` }}
      >
        {which === 0 ? (
          <span className="block h-5 w-5 rounded-full" style={{ boxShadow: "inset -6px -2px 0 0 var(--a-on)" }} />
        ) : (
          <span className="block h-5 w-5 rounded-full bg-[#F2A63A]" />
        )}
      </button>
    );
  };

  return (
    <div className={`transition-opacity ${enabled ? "" : "opacity-40"}`}>
      <div className="relative mx-1 mt-4 h-14">
        <div ref={bar} className="absolute inset-x-0 inset-y-2 flex items-center justify-between" aria-hidden="true">
          {Array.from({ length: 25 }, (_, i) => (
            <i key={i} className={`block w-[2px] ${i % 6 === 0 ? "h-[18px] bg-[var(--a-edge)]" : "h-2 bg-[var(--a-line)]"}`} />
          ))}
          <div
            className="absolute inset-y-0 rounded-[20px] transition-[left,right] duration-150"
            style={{ left: `${(a / 24) * 100}%`, right: `${100 - (b / 24) * 100}%`, background: "linear-gradient(90deg,#33457a,#151f42 45%,#b9785a)" }}
          />
        </div>
        {knob(0)}
        {knob(1)}
      </div>
      <div className="mx-1 mt-1 flex justify-between text-[12.5px] font-bold text-[var(--a-mute)]" aria-hidden="true">
        <span>Noon</span>
        <span>6 PM</span>
        <span>Midnight</span>
        <span>6 AM</span>
        <span>Noon</span>
      </div>
    </div>
  );
}
