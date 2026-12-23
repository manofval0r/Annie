/** Her face as a small picture (faceSvg in the mockup). */
export function CatFace({ width = 78 }: { width?: number }) {
  return (
    <svg width={width} viewBox="0 0 14 13" shapeRendering="crispEdges" aria-hidden="true" className="block shrink-0">
      <path fill="#6F7A8A" d="M0 3h1V1h1V0h1v1h1v1h1v1h4V2h1V1h1V0h1v1h1v2h1v8h-1v1h-2v1H4v-1H2v-1H0z" />
      <path fill="#14161C" d="M1 4h12v6h-1v1h-2v1H4v-1H2v-1H1zM2 2h1v2H2zM11 2h1v2h-1z" />
      <path fill="#C3CBD6" d="M2 1h1v1H2zM11 1h1v1h-1zM5 4h4v1H5zM6 9h2v1H6z" />
      <path fill="#F4F6F8" d="M3 6h3v2H3zM8 6h3v2H8z" />
      <path fill="#14161C" d="M4 7h1v1H4zM9 7h1v1H9z" />
    </svg>
  );
}

/** A switch whose knob is Annie: awake when on, asleep when off. */
export function CatToggle({ on, label, onChange }: { on: boolean; label: string; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} className="relative block h-11 w-16 shrink-0">
      <span className={`absolute inset-x-[2px] bottom-[6px] top-[8px] rounded-full transition-colors ${on ? "bg-[#2FB58A]" : "bg-[var(--a-line)]"}`} />
      <svg viewBox="0 0 14 13" shapeRendering="crispEdges" aria-hidden="true" className="absolute left-1 top-[5px] w-[30px] transition-transform duration-200 ease-[cubic-bezier(.3,1.5,.5,1)] motion-reduce:transition-none" style={{ transform: on ? "translateX(23px)" : "none" }}>
        <path fill={on ? "#14161C" : "var(--a-mute)"} d="M0 3h1V1h1V0h1v1h1v1h1v1h4V2h1V1h1V0h1v1h1v2h1v10H0z" />
        {on ? <path fill="#F4F6F8" d="M3 6h3v3H3zM8 6h3v3H8z" /> : <path fill="var(--a-card)" d="M3 8h3v1H3zM8 8h3v1H8z" />}
      </svg>
    </button>
  );
}

const PAW = "M4 7h6v1H4zM3 8h8v3H3zM4 11h6v1H4zM1 4h2v3H1zM4 1h2v4H4zM8 1h2v4H8zM11 4h2v3h-2z";

/** What is left, as a trail of her paw prints: each print is a tenth, and they are walked off as it is used. */
export function PawMeter({ part, label }: { part: number; label: string }) {
  const left = Math.max(0, Math.min(1, 1 - part)) * 10;
  return (
    <div role="img" aria-label={label} className="flex justify-between gap-1">
      {Array.from({ length: 10 }, (_, i) => {
        const full = Math.max(0, Math.min(1, left - i));
        return (
          <svg key={i} viewBox="0 0 14 13" shapeRendering="crispEdges" className="w-full max-w-[34px]" style={{ transform: `rotate(${i % 2 ? 12 : -12}deg) translateY(${i % 2 ? 2 : -2}px)` }}>
            <path d={PAW} fill="var(--a-line)" />
            <path d={PAW} fill={left < 1 ? "var(--a-err)" : "#F2A93B"} style={{ clipPath: `inset(0 ${(1 - full) * 100}% 0 0)` }} />
          </svg>
        );
      })}
    </div>
  );
}
