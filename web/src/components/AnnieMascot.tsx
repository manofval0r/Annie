import { useEffect, useRef, useState } from "react";

interface AnnieMascotProps {
  size?: number;
  className?: string;
  state?: "idle" | "thinking" | "alert";
  interactive?: boolean;
  moodOverride?: "rest" | "nap" | "purr" | "zoomies";
}

type IdleMode = "rest" | "groom" | "nap" | "purr";

const PALETTE: Record<string, string> = {
  O: "#565F6D", // crisp gunmetal rim
  H: "#9CA6B4", // brushed chrome top specular
  B: "#14161C", // deep obsidian fur
  S: "#222631", // carbon charcoal shading
  M: "#394150", // inner ear & paw highlight
  N: "#929BA8", // tiny silver nose
};

// Classic rested sitting cat silhouette (32x32, true to reference)
const HEAD_GRID: string[] = [
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  ".....OBMBBHHHHBBMBO.............",
  ".....OBBBSSSSSSBBBO.............",
  ".....OBBBBBBBBBBBBO.............",
  ".....OSBBBBBBBBBBSO.............",
  ".....OSBBBBBBBBBBSO.............",
  ".....OBBBBBNNBBBBBO.............",
  "......OBSBSSSSBSBO..............",
  ".......OBBSSSSBBO...............",
  "........OOBBBBOO................",
];

const BODY_GRID: string[] = [
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "................................",
  "........OSSBBBBO................",
  "........OSSBBBBBO...............",
  ".......OSSBBBBBBBO..............",
  ".......OSBBBBBSBBBO.............",
  ".......OSBBBBBBSSBBO............",
  ".......OSBBSBBBSSBBO............",
  ".......OBBBSBBBBSSBBO...........",
  ".......OBSBSBBBBSSBBO...........",
  ".......OBSBSBBBBBSSBO...........",
  ".......OBSBSBBBBBBBBO...........",
  ".......OBSBSBBBBBBBBO...........",
  ".......OBSMBSBMBBBBBO...........",
  "......OBMMOBMMOBBBBBO...........",
  "......OOOOOOOOOOOOOOO...........",
];

const TAIL_FRAMES: Array<Array<[number, number, string]>> = [
  [
    [21, 26, "O"], [22, 26, "O"], [21, 27, "B"], [22, 27, "O"],
    [22, 25, "O"], [23, 25, "O"], [23, 26, "O"],
    [23, 24, "B"], [24, 24, "O"], [22, 24, "O"],
    [23, 23, "B"], [24, 23, "O"], [22, 23, "O"],
    [23, 22, "S"], [24, 22, "O"], [22, 22, "O"],
    [22, 21, "S"], [23, 21, "O"], [21, 21, "O"],
    [22, 20, "B"], [23, 20, "O"], [21, 20, "O"],
    [22, 19, "B"], [23, 19, "O"], [21, 19, "O"],
    [23, 18, "S"], [24, 18, "O"], [22, 18, "O"],
    [24, 17, "S"], [25, 17, "O"], [23, 17, "O"],
    [24, 16, "B"], [25, 16, "H"], [26, 16, "O"], [23, 16, "O"],
    [24, 15, "H"], [25, 15, "H"], [26, 15, "O"],
    [26, 17, "S"], [27, 17, "O"],
    [26, 18, "O"],
  ],
  [
    [21, 26, "O"], [22, 26, "O"], [21, 27, "B"], [22, 27, "O"],
    [22, 25, "O"], [23, 25, "O"], [23, 26, "O"],
    [23, 24, "B"], [24, 24, "O"], [22, 24, "O"],
    [24, 23, "B"], [25, 23, "O"], [23, 23, "O"],
    [24, 22, "S"], [25, 22, "O"], [23, 22, "O"],
    [23, 21, "S"], [24, 21, "O"], [22, 21, "O"],
    [23, 20, "B"], [24, 20, "O"], [22, 20, "O"],
    [23, 19, "B"], [24, 19, "O"], [22, 19, "O"],
    [24, 18, "S"], [25, 18, "O"], [23, 18, "O"],
    [25, 17, "S"], [26, 17, "O"], [24, 17, "O"],
    [25, 16, "B"], [26, 16, "H"], [27, 16, "O"], [24, 16, "O"],
    [25, 15, "H"], [26, 15, "H"], [27, 15, "O"],
    [27, 17, "S"], [28, 17, "O"],
    [27, 18, "O"],
  ],
  [
    [21, 26, "O"], [22, 26, "O"], [21, 27, "B"], [22, 27, "O"],
    [22, 25, "O"], [23, 25, "O"], [23, 26, "O"],
    [23, 24, "B"], [24, 24, "O"], [22, 24, "O"],
    [23, 23, "B"], [24, 23, "O"], [22, 23, "O"],
    [22, 22, "S"], [23, 22, "O"], [21, 22, "O"],
    [22, 21, "S"], [23, 21, "O"], [21, 21, "O"],
    [21, 20, "B"], [22, 20, "O"], [20, 20, "O"],
    [21, 19, "B"], [22, 19, "O"], [20, 19, "O"],
    [22, 18, "S"], [23, 18, "O"], [21, 18, "O"],
    [23, 17, "S"], [24, 17, "O"], [22, 17, "O"],
    [23, 16, "B"], [24, 16, "H"], [25, 16, "O"], [22, 16, "O"],
    [23, 15, "H"], [24, 15, "H"], [25, 15, "O"],
    [25, 17, "S"], [26, 17, "O"],
    [25, 18, "O"],
  ],
];

const TAIL_CYCLE = [0, 1, 2, 1];

function toRects(grid: string[]) {
  const out: Array<{ x: number; y: number; w: number; fill: string }> = [];
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    let x = 0;
    while (x < row.length) {
      const fill = PALETTE[row[x]];
      if (!fill) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === row[x]) w++;
      out.push({ x, y, w, fill });
      x += w;
    }
  }
  return out;
}

const HEAD_RECTS = toRects(HEAD_GRID);
const BODY_RECTS = toRects(BODY_GRID);

/**
 * Rested, charming 32x32 sitting pixel cat companion in Obsidian & Brushed Chrome.
 * Stays calmly in one spot while cycling natural cat behaviors:
 * - Rested breathing, curled tail sway, cursor-tracking eyes, natural blinks
 * - Periodic paw-licking / face grooming
 * - Occasional cozy nap (z Z) that wakes on hover/click or when thinking
 * - Gentle subtle shift in place + joyful purr hop (^ ^ + :3 + sparkles) on tap
 */
export function AnnieMascot({
  size = 44,
  className = "",
  state = "idle",
  interactive = true,
  moodOverride,
}: AnnieMascotProps) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const purrTimerRef = useRef<number | null>(null);

  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blink, setBlink] = useState(false);
  const [tailStep, setTailStep] = useState(0);
  const [subFrame, setSubFrame] = useState(0);
  const [mode, setMode] = useState<IdleMode>("rest");
  const [shiftX, setShiftX] = useState(0);

  useEffect(() => {
    return () => {
      if (purrTimerRef.current !== null) window.clearTimeout(purrTimerRef.current);
    };
  }, []);

  // Wake up immediately when Annie starts thinking, or apply explicit /cat mood override
  useEffect(() => {
    if (moodOverride === "nap") {
      setMode("nap");
      return;
    }
    if (moodOverride === "purr" || moodOverride === "zoomies") {
      setMode("purr");
      return;
    }
    if (state === "thinking" && (mode === "nap" || mode === "groom")) {
      setMode("rest");
    }
  }, [state, mode, moodOverride]);

  // Cursor-tracking pupils
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !interactive) return;
    const onMove = (e: PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 240));
      setGaze({ x: dx > 0.35 ? 1 : dx < -0.35 ? -1 : 0, y: 0 });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [interactive]);

  // Natural periodic blink
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t: number | undefined;
    const i = window.setInterval(() => {
      setBlink(true);
      t = window.setTimeout(() => setBlink(false), 140);
    }, 4200);
    return () => {
      window.clearInterval(i);
      if (t) window.clearTimeout(t);
    };
  }, []);

  // Tail sway & grooming sub-frame ticker
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ms = state === "thinking" ? 210 : mode === "groom" ? 320 : 820;
    const i = window.setInterval(() => {
      setTailStep((s) => (s + 1) % TAIL_CYCLE.length);
      setSubFrame((f) => (f + 1) % 4);
    }, ms);
    return () => window.clearInterval(i);
  }, [state, mode]);

  // Natural rested idle cycle: rest -> groom (lick paw) -> rest -> small shift -> cozy nap
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (state === "thinking" || !interactive) return;

    let step = 0;
    const id = window.setInterval(() => {
      step = (step + 1) % 10;
      setMode((cur) => {
        if (cur === "purr") return cur;
        if (step === 3 || step === 4) return "groom"; // lick paw for ~5s
        if (step === 7) {
          setShiftX((s) => (s === 0 ? 1.5 : s > 0 ? -1.5 : 0)); // tiny calm shift in place
          return "rest";
        }
        if (step === 8 || step === 9) return "nap"; // brief cozy nap
        return "rest";
      });
    }, 2600);
    return () => window.clearInterval(id);
  }, [state, interactive]);

  const handleClick = () => {
    if (!interactive) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (purrTimerRef.current !== null) window.clearTimeout(purrTimerRef.current);
    setMode("purr");
    setTailStep((s) => (s + 1) % TAIL_CYCLE.length);
    purrTimerRef.current = window.setTimeout(() => {
      purrTimerRef.current = null;
      setMode("rest");
    }, 950);
  };

  const tailFrame = TAIL_CYCLE[tailStep];
  const lickUp = mode === "groom" && subFrame % 2 === 1;
  const headBobY = mode === "purr" ? -1 : mode === "groom" ? (lickUp ? 0.6 : 0) : subFrame % 2 === 0 ? 0 : 0.25;
  const earTwitch = mode === "purr" ? -1 : mode === "groom" && lickUp ? 1 : 0;

  return (
    <button
      ref={ref}
      type="button"
      disabled={!interactive}
      onClick={handleClick}
      onMouseEnter={() => {
        if (mode === "nap") setMode("rest");
      }}
      aria-label="Annie pixel cat companion"
      style={{
        width: size,
        height: size,
        transform: `translate3d(${shiftX}px, ${mode === "purr" ? -3 : 0}px, 0)`,
      }}
      className={`group relative grid shrink-0 place-items-center rounded-xl transition-transform duration-300 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8] ${
        interactive ? "cursor-pointer hover:scale-105 active:scale-95" : "cursor-default"
      } ${className}`}
    >
      <svg
        viewBox="0 0 32 32"
        width={size}
        height={size}
        shapeRendering="crispEdges"
        className="overflow-visible"
        aria-hidden="true"
      >
        {/* Soft ground shadow */}
        <rect
          x={mode === "purr" ? 8 : 6}
          y="29"
          width={mode === "purr" ? 13 : 16}
          height="1"
          fill="#A8B0B8"
          opacity={mode === "purr" ? 0.14 : 0.24}
        />

        {/* === ANIMATED CURLED TAIL === */}
        {TAIL_FRAMES[tailFrame].map(([x, y, code], idx) => (
          <rect key={`t-${idx}`} x={x} y={y} width="1" height="1" fill={PALETTE[code]} />
        ))}

        {/* === RESTED SITTING BODY === */}
        {BODY_RECTS.map((r, idx) => (
          <rect key={`b-${idx}`} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
        ))}

        {/* === HEAD + EARS + EXPRESSIONS === */}
        <g transform={`translate(0, ${headBobY})`}>
          {/* Left ear */}
          <rect x="6" y={3 + earTwitch} width="1" height="1" fill="#9CA6B4" />
          <rect x="7" y={3 + earTwitch} width="1" height="1" fill="#565F6D" />
          <rect x="6" y={4 + earTwitch} width="1" height="2" fill="#565F6D" />
          <rect x="7" y={4 + earTwitch} width="1" height="2" fill="#394150" />
          <rect x="8" y={4 + earTwitch} width="1" height="1" fill="#565F6D" />
          <rect x="8" y={5 + earTwitch} width="1" height="1" fill="#14161C" />
          <rect x="9" y={5 + earTwitch} width="1" height="1" fill="#565F6D" />

          {/* Right ear */}
          <rect x="17" y={3 + (mode === "purr" ? -1 : 0)} width="1" height="1" fill="#9CA6B4" />
          <rect x="16" y={3 + (mode === "purr" ? -1 : 0)} width="1" height="1" fill="#565F6D" />
          <rect x="17" y={4 + (mode === "purr" ? -1 : 0)} width="1" height="2" fill="#565F6D" />
          <rect x="16" y={4 + (mode === "purr" ? -1 : 0)} width="1" height="2" fill="#394150" />
          <rect x="15" y={4 + (mode === "purr" ? -1 : 0)} width="1" height="1" fill="#565F6D" />
          <rect x="15" y={5 + (mode === "purr" ? -1 : 0)} width="1" height="1" fill="#14161C" />
          <rect x="14" y={5 + (mode === "purr" ? -1 : 0)} width="1" height="1" fill="#565F6D" />

          {/* Head pixels */}
          {HEAD_RECTS.map((r, idx) => (
            <rect key={`h-${idx}`} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
          ))}

          {/* Subtle whiskers */}
          <rect x="3" y="10" width="2" height="1" fill="#A8B0B8" opacity="0.35" />
          <rect x="4" y="12" width="2" height="1" fill="#A8B0B8" opacity="0.25" />
          <rect x="19" y="10" width="2" height="1" fill="#A8B0B8" opacity="0.35" />
          <rect x="18" y="12" width="2" height="1" fill="#A8B0B8" opacity="0.25" />

          {/* === EYES BY STATE === */}
          {mode === "purr" ? (
            <>
              <rect x="8" y="10" width="1" height="1" fill="#D6DCE2" />
              <rect x="9" y="9" width="1" height="1" fill="#F4F6F8" />
              <rect x="10" y="10" width="1" height="1" fill="#D6DCE2" />
              <rect x="13" y="10" width="1" height="1" fill="#D6DCE2" />
              <rect x="14" y="9" width="1" height="1" fill="#F4F6F8" />
              <rect x="15" y="10" width="1" height="1" fill="#D6DCE2" />
              <rect x="10" y="12" width="1" height="1" fill="#9CA6B4" />
              <rect x="13" y="12" width="1" height="1" fill="#9CA6B4" />
            </>
          ) : mode === "nap" || mode === "groom" || blink ? (
            <>
              <rect x="8" y="10" width="3" height="1" fill="#9CA6B4" />
              <rect x="13" y="10" width="3" height="1" fill="#9CA6B4" />
              {/* Tiny tongue pixel during paw-lick */}
              {mode === "groom" && lickUp && <rect x="11" y="12" width="2" height="1" fill="#D6DCE2" />}
            </>
          ) : (
            <>
              <rect x="8" y="9" width="3" height="2" fill="#D6DCE2" />
              <rect x="8" y="9" width="1" height="1" fill="#F4F6F8" />
              <rect x={9 + (state === "thinking" ? (tailFrame === 1 ? 1 : 0) : gaze.x)} y="10" width="1" height="1" fill="#0D0E11" />

              <rect x="13" y="9" width="3" height="2" fill="#D6DCE2" />
              <rect x="13" y="9" width="1" height="1" fill="#F4F6F8" />
              <rect x={14 + (state === "thinking" ? (tailFrame === 1 ? 1 : 0) : gaze.x)} y="10" width="1" height="1" fill="#0D0E11" />
            </>
          )}
        </g>

        {/* === PAW-LICKING / GROOMING OVERLAY === */}
        {mode === "groom" && (
          <g transform={`translate(0, ${lickUp ? -1 : 0})`}>
            <rect x="6" y="13" width="4" height="1" fill="#565F6D" />
            <rect x="6" y="14" width="4" height="2" fill="#14161C" />
            <rect x="7" y="14" width="2" height="1" fill="#9CA6B4" />
            <rect x="6" y="16" width="4" height="1" fill="#565F6D" />
          </g>
        )}

        {/* === FLOATING MOOD PIXELS === */}
        {mode === "purr" && (
          <g>
            <rect x="21" y="4" width="1" height="3" fill="#F4F6F8" />
            <rect x="20" y="5" width="3" height="1" fill="#F4F6F8" />
            <rect x="3" y="5" width="1" height="1" fill="#D6DCE2" />
          </g>
        )}
        {mode === "nap" && (
          <g opacity="0.8">
            <rect x={21 + (subFrame % 2)} y={6 - (subFrame % 2)} width="2" height="1" fill="#D6DCE2" />
            <rect x={22 + (subFrame % 2)} y={7 - (subFrame % 2)} width="1" height="1" fill="#D6DCE2" />
            <rect x={21 + (subFrame % 2)} y={8 - (subFrame % 2)} width="2" height="1" fill="#D6DCE2" />
          </g>
        )}
        {state === "thinking" && mode !== "purr" && (
          <g>
            <rect x={21 + tailFrame} y="6" width="1" height="1" fill="#F4F6F8" />
            <rect x={23 + ((tailFrame + 1) % 3)} y="4" width="1" height="1" fill="#A8B0B8" />
          </g>
        )}
      </svg>
    </button>
  );
}
