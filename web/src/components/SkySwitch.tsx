import { useRef, useState, type CSSProperties } from "react";

/** Light or dark, set by moving the sun: drag the ball or tap the sky, and the new look spreads out from it. */
export function SkySwitch({ dark, onPick }: { dark: boolean; onPick: (dark: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const at = (x: number) => { const r = box.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, ((x - r.left) / r.width - 0.18) / 0.64)); };
  const k = drag ?? (dark ? 1 : 0);
  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label="Light or dark"
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={dark ? 1 : 0}
      aria-valuetext={dark ? "Dark" : "Light"}
      className={`annie-sky ${drag !== null ? "live" : ""}`}
      style={{ "--k": k } as CSSProperties}
      onPointerDown={(e) => { start.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (start.current !== null && (drag !== null || Math.abs(e.clientX - start.current) > 5)) setDrag(at(e.clientX)); }}
      onPointerUp={(e) => {
        if (start.current === null) return;
        const want = drag !== null ? at(e.clientX) > 0.5 : !dark;
        start.current = null;
        setDrag(null);
        if (want !== dark) onPick(want);
      }}
      onPointerCancel={() => { start.current = null; setDrag(null); }}
      onKeyDown={(e) => {
        if (!/Arrow|Enter| /.test(e.key)) return;
        e.preventDefault();
        onPick(e.key === "ArrowLeft" ? false : e.key === "ArrowRight" ? true : !dark);
      }}
    >
      <i className="stars" />
      <svg className="hills" viewBox="0 0 372 60" preserveAspectRatio="none" aria-hidden="true">
        <path className="far" d="M0 34C60 8 120 20 176 30s120-22 196-6v36H0z" />
        <path className="near" d="M0 46c70-18 130 4 196-4s110-12 176 4v14H0z" />
      </svg>
      <b className="ball"><u /></b>
      <span className="word">{dark ? "Dark" : "Light"}</span>
    </div>
  );
}

/** A row of choices with one marker that slides to the picked one. */
export function Segments<T extends string>({ label, options, value, onPick }: { label: string; options: [T, string][]; value: T; onPick: (v: T) => void }) {
  const n = Math.max(0, options.findIndex(([v]) => v === value));
  return (
    <div role="radiogroup" aria-label={label} className="relative grid flex-1 rounded-full bg-[var(--a-bg)] p-1" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      <span aria-hidden="true" className="absolute bottom-1 left-1 top-1 rounded-full bg-[var(--a-inv)] transition-transform duration-300 ease-[cubic-bezier(.3,1.1,.4,1)] motion-reduce:transition-none" style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${n * 100}%)` }} />
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onPick(v)} className={`relative min-h-[44px] rounded-full px-2 text-[14.5px] font-extrabold transition-colors duration-200 ${v === value ? "text-[var(--a-on)]" : "text-[var(--a-mute)]"}`}>{text}</button>
      ))}
    </div>
  );
}
