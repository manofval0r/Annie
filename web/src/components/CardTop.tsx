import type { ReactNode } from "react";

/** A card's coloured top with its own drawing: the same scenes the phone app draws. */

const CREAM = "#FFF8EE";
const GOLD = "#FFC24D";
const INK = "#14161B";

const coins = (
  <>
    {[0, 1, 2, 3].map((i) => (
      <g key={i}>
        <ellipse cx="41" cy={80 - i * 12} rx="23" ry="9" fill="#B97F14" />
        <ellipse cx="41" cy={75 - i * 12} rx="23" ry="9" fill={GOLD} />
      </g>
    ))}
    <g className="cm-bob">
      <circle cx="74" cy="30" r="22" fill={GOLD} />
      <circle cx="74" cy="30" r="16" fill="none" stroke="#B97F14" strokeWidth="3" />
      <path d="M74 20v20" stroke="#B97F14" strokeWidth="3.5" strokeLinecap="round" />
    </g>
  </>
);

const SCENES = {
  file: {
    from: "#163F3A",
    to: "#2C7A6B",
    art: (
      <g className="cm-bob">
        <path d="M24 10h38l18 18v62H24Z" fill={CREAM} />
        <path d="M62 10v18h18Z" fill={GOLD} />
        <path d="M34 42h34M34 54h34M34 66h22" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <circle className="cm-pulse" cx="72" cy="74" r="7" fill="#E0533F" />
      </g>
    ),
  },
  money: { from: "#0F3D2E", to: "#1F6B45", art: coins },
  spend: { from: "#5A3A08", to: "#8A5A0B", art: coins },
  mail: {
    from: "#1C4587",
    to: "#3B6FD1",
    art: (
      <g className="cm-bob">
        <rect x="10" y="26" width="78" height="54" rx="8" fill={CREAM} />
        <path d="M12 30L49 60L86 30" fill="none" stroke="#E0533F" strokeWidth="5" strokeLinecap="round" />
        <circle className="cm-pulse" cx="84" cy="26" r="11" fill={GOLD} />
      </g>
    ),
  },
  watch: {
    from: "#2A1B47",
    to: "#5B3A8E",
    art: (
      <g className="cm-blink">
        <path d="M6 50Q50 4 94 50Q50 96 6 50Z" fill={CREAM} />
        <g className="cm-look">
        <circle cx="50" cy="50" r="24" fill={GOLD} />
        <ellipse cx="50" cy="50" rx="7" ry="22" fill={INK} />
        <circle cx="56" cy="40" r="5" fill="#fff" />
        </g>
      </g>
    ),
  },
  day: {
    from: "#7A3B10",
    to: "#C0604F",
    art: (
      <>
        <rect x="14" y="16" width="72" height="70" rx="8" fill={CREAM} />
        <rect x="14" y="16" width="72" height="20" rx="8" fill="#E5533F" />
        {[0, 1, 2].flatMap((r) =>
          [0, 1, 2, 3].map((c) => <rect key={`${r}-${c}`} className={r === 1 && c === 2 ? "cm-pulse" : undefined} x={22 + c * 15} y={44 + r * 13} width="10" height="8" rx="2" fill={r === 1 && c === 2 ? INK : "#D9CFBE"} />),
        )}
      </>
    ),
  },
  search: {
    from: "#0F4757",
    to: "#1D7F95",
    art: (
      <g className="cm-sweep">
        <circle cx="44" cy="42" r="26" fill="none" stroke={CREAM} strokeWidth="9" />
        <path d="M63 61L86 84" stroke={CREAM} strokeWidth="11" strokeLinecap="round" />
      </g>
    ),
  },
};

export function CardTop({ scene, title, meta, figure, note, children }: { scene: keyof typeof SCENES; title: string; meta?: string; figure?: string; note?: string; children?: ReactNode }) {
  const s = SCENES[scene];
  return (
    <div className="relative min-h-[112px] p-4 text-white" style={{ background: `linear-gradient(${s.from}, ${s.to})` }}>
      <svg viewBox="0 0 100 100" aria-hidden="true" className="pointer-events-none absolute right-3.5 top-3.5 h-20 w-20">
        {s.art}
      </svg>
      <div className="pr-24">
        <h3 className="line-clamp-3 text-[17px] font-black leading-tight">{title}</h3>
        {meta && <div className="text-[12px] font-bold opacity-80">{meta}</div>}
      </div>
      {figure && <div className={`mt-2.5 font-black leading-tight tracking-tight ${figure.length > 11 ? "text-[25px]" : "text-[36px]"}`}>{figure}</div>}
      {note && <div className="text-[13.5px] font-semibold opacity-90">{note}</div>}
      {children}
    </div>
  );
}
