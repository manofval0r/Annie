import { useEffect, useRef, useState } from "react";

interface AnnieMascotProps {
  size?: number;
  className?: string;
  state?: "idle" | "thinking" | "alert";
  interactive?: boolean;
}

type TapMood = "none" | "purr" | "wave" | "curious";

const PALETTE: Record<string, string> = {
  O: "#58606E", // crisp gunmetal rim
  H: "#949DA9", // brushed chrome specular
  B: "#15171D", // deep obsidian fur
  S: "#222630", // carbon charcoal shading
  M: "#383F4D", // inner ear & paw highlight
  N: "#8E97A4", // silver nose
};

// Head grid (rows 6..14) so head+ears can bob/tilt independently of the seated body
const CAT_HEAD_GRID: string[] = [
  "................................", // 0
  "................................", // 1
  "................................", // 2
  "................................", // 3
  "................................", // 4
  "................................", // 5
  ".....OBMBBHHHHBBMBO.............", // 6  forehead crown
  ".....OBBBSSSSSSBBBO.............", // 7
  ".....OBBBBBBBBBBBBO.............", // 8
  ".....OSBBBBBBBBBBSO.............", // 9  eye row 1
  ".....OSBBBBBBBBBBSO.............", // 10 eye row 2
  ".....OBBBBBNNBBBBBO.............", // 11 tiny nose
  "......OBSBSSSSBSBO..............", // 12 soft cheeks
  ".......OBBSSSSBBO...............", // 13 chin
  "........OOBBBBOO................", // 14 neck join
];

// Seated torso + haunch (rows 15..28; front paws rendered dynamically on top!)
const CAT_TORSO_GRID: string[] = [
  "................................", // 0
  "................................", // 1
  "................................", // 2
  "................................", // 3
  "................................", // 4
  "................................", // 5
  "................................", // 6
  "................................", // 7
  "................................", // 8
  "................................", // 9
  "................................", // 10
  "................................", // 11
  "................................", // 12
  "................................", // 13
  "................................", // 14
  "........OSSBBBBO................", // 15 neck
  "........OSSBBBBBO...............", // 16 chest
  ".......OSSBBBBBBBO..............", // 17
  ".......OSBBBBBSBBBO.............", // 18
  ".......OSBBBBBBSSBBO............", // 19
  ".......OSBBSBBBSSBBO............", // 20
  ".......OBBBSBBBBSSBBO...........", // 21 haunch curve
  ".......OBSBSBBBBSSBBO...........", // 22
  ".......OBSBSBBBBBSSBO...........", // 23
  ".......OBSBSBBBBBBBBO...........", // 24
  ".............OBBBBBBO...........", // 25 back haunch lower
  ".............OBBBBBBO...........", // 26
  ".............OBBBBBBO...........", // 27
  ".............OOOOOOOO...........", // 28 back base
];

// 3-position S-tail (ping-ponged 0 -> 1 -> 2 -> 1 for seamless motion)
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
const TAP_MOODS: TapMood[] = ["purr", "wave", "curious"];

function renderGridRects(grid: string[]) {
  const rects: Array<{ x: number; y: number; w: number; fill: string }> = [];
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const fill = PALETTE[ch];
      if (!fill) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w++;
      rects.push({ x, y, w, fill });
      x += w;
    }
  }
  return rects;
}

const HEAD_RECTS = renderGridRects(CAT_HEAD_GRID);
const TORSO_RECTS = renderGridRects(CAT_TORSO_GRID);

/**
 * 32x32 2D animated pixel cat companion in Obsidian & Brushed Chrome.
 * - Independent animated head/ears (breathing bob, ear twitch, curious tilt)
 * - Animated front legs & paws (gentle idle paw-knead, thinking paw-tap, playful wave)
 * - Ping-pong 4-step curled S-tail sway
 * - 3 rotating tap reactions (Joyful Purr Hop ^ ^, Cheeky Paw Wave & Wink, Curious Starry Tilt)
 * - Respects prefers-reduced-motion
 */
export function AnnieMascot({
  size = 44,
  className = "",
  state = "idle",
  interactive = true,
}: AnnieMascotProps) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const tapTimerRef = useRef<number | null>(null);
  const tapCountRef = useRef(0);

  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blink, setBlink] = useState(false);
  const [tapMood, setTapMood] = useState<TapMood>("none");
  const [tailStep, setTailStep] = useState(0);
  const [pawStep, setPawStep] = useState<0 | 1 | 2>(0); // 0=rest, 1=left paw lift, 2=right paw lift
  const [breathe, setBreathe] = useState(false);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
    };
  }, []);

  // Cursor-tracking pupils
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !interactive) return;

    const onMove = (e: PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 260));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 260));
      setGaze({
        x: dx > 0.35 ? 1 : dx < -0.35 ? -1 : 0,
        y: dy > 0.45 ? 1 : 0,
      });
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [interactive]);

  // Natural periodic cat blink
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    let blinkTimeout: number | undefined;
    const interval = window.setInterval(() => {
      setBlink(true);
      blinkTimeout = window.setTimeout(() => setBlink(false), 140);
    }, 4300);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, []);

  // Smooth ping-pong tail sway
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const ms = state === "thinking" || tapMood !== "none" ? 190 : 720;
    const id = window.setInterval(() => setTailStep((s) => (s + 1) % TAIL_CYCLE.length), ms);
    return () => window.clearInterval(id);
  }, [state, tapMood]);

  // Gentle breathing bob + animated front paw knead/tap
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    let tick = 0;
    const ms = state === "thinking" ? 320 : 1200;
    const id = window.setInterval(() => {
      tick++;
      setBreathe((b) => !b);
      if (state === "thinking") {
        setPawStep((tick % 2 === 0 ? 1 : 2) as 1 | 2);
      } else {
        // Periodic subtle paw shift every couple breaths
        const mod = tick % 6;
        setPawStep(mod === 2 ? 1 : mod === 5 ? 2 : 0);
      }
    }, ms);
    return () => window.clearInterval(id);
  }, [state]);

  const handleClick = () => {
    if (!interactive) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);

    const nextMood = TAP_MOODS[tapCountRef.current % TAP_MOODS.length];
    tapCountRef.current += 1;
    setTapMood(nextMood);
    setTailStep((s) => (s + 1) % TAIL_CYCLE.length);

    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      setTapMood("none");
    }, 950);
  };

  const tailFrame = TAIL_CYCLE[tailStep];
  const eyeBase = state === "alert" || tapMood === "curious" ? "#F4F6F8" : "#D6DCE2";
  const pupilDx = state === "thinking" ? (tailFrame === 1 ? 1 : 0) : gaze.x;

  const headBobY = tapMood === "purr" ? -1 : breathe ? 0.35 : 0;
  const headTilt = tapMood === "curious" ? -6 : tapMood === "wave" ? 4 : 0;
  const leftEarDy = tapMood === "wave" ? 1 : tapMood === "purr" || state === "alert" ? -1 : 0;
  const rightEarDy = tapMood === "purr" || tapMood === "curious" || state === "alert" ? -1 : 0;

  const leftPawRaised = tapMood === "wave" ? 2 : tapMood === "purr" || pawStep === 1 ? 1 : 0;
  const rightPawRaised = tapMood === "curious" || pawStep === 2 ? 1 : 0;
  const hopClass = tapMood === "purr" ? "-translate-y-1 scale-105" : "";

  return (
    <button
      ref={ref}
      type="button"
      disabled={!interactive}
      onClick={handleClick}
      aria-label="Annie pixel cat companion"
      style={{ width: size, height: size }}
      className={`group relative grid shrink-0 place-items-center rounded-xl transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8] ${
        interactive ? "cursor-pointer hover:scale-105 active:scale-95" : "cursor-default"
      } ${hopClass} ${className}`}
    >
      <svg
        viewBox="0 0 32 32"
        width={size}
        height={size}
        shapeRendering="crispEdges"
        className="overflow-visible"
        aria-hidden="true"
      >
        {/* Ground shadow (shrinks slightly during purr hop) */}
        <rect
          x={tapMood === "purr" ? 8 : 6}
          y="29"
          width={tapMood === "purr" ? 13 : 16}
          height="1"
          fill="#A8B0B8"
          opacity={tapMood === "purr" ? 0.14 : 0.24}
        />

        {/* === ANIMATED CURLED PIXEL TAIL === */}
        {TAIL_FRAMES[tailFrame].map(([x, y, code], idx) => (
          <rect key={`t-${idx}`} x={x} y={y} width="1" height="1" fill={PALETTE[code]} />
        ))}

        {/* === SEATED CAT TORSO & HAUNCH === */}
        {TORSO_RECTS.map((r, idx) => (
          <rect key={`b-${idx}`} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
        ))}

        {/* === ANIMATED FRONT LEGS & PAWS === */}
        {/* Left front leg & paw (lifts to knead, tap, or wave!) */}
        {leftPawRaised === 2 ? (
          // Playful raised wave paw!
          <g>
            <rect x="4" y="21" width="3" height="1" fill="#58606E" />
            <rect x="3" y="22" width="1" height="2" fill="#58606E" />
            <rect x="4" y="22" width="3" height="2" fill="#15171D" />
            <rect x="4" y="22" width="2" height="1" fill="#949DA9" />
            <rect x="4" y="24" width="4" height="1" fill="#58606E" />
            <rect x="7" y="25" width="3" height="3" fill="#15171D" />
            <rect x="7" y="28" width="4" height="1" fill="#58606E" />
          </g>
        ) : (
          <g transform={`translate(0, ${-leftPawRaised})`}>
            <rect x="7" y="25" width="1" height="3" fill="#58606E" />
            <rect x="8" y="25" width="2" height="2" fill="#15171D" />
            <rect x="9" y="25" width="1" height="2" fill="#222630" />
            <rect x="6" y="27" width="1" height="1" fill="#58606E" />
            <rect x="7" y="27" width="1" height="1" fill="#15171D" />
            <rect x="8" y="27" width="2" height="1" fill={leftPawRaised ? "#949DA9" : "#383F4D"} />
            <rect x="10" y="25" width="1" height="3" fill="#58606E" />
            <rect x="6" y="28" width="5" height="1" fill="#58606E" />
          </g>
        )}

        {/* Right front leg & paw (alternates knead/tap) */}
        <g transform={`translate(0, ${-rightPawRaised})`}>
          <rect x="10" y="25" width="1" height="3" fill="#58606E" />
          <rect x="11" y="25" width="2" height="2" fill="#15171D" />
          <rect x="12" y="25" width="1" height="2" fill="#222630" />
          <rect x="11" y="27" width="2" height="1" fill={rightPawRaised ? "#949DA9" : "#383F4D"} />
          <rect x="13" y="25" width="1" height="3" fill="#58606E" />
          <rect x="10" y="28" width="4" height="1" fill="#58606E" />
        </g>

        {/* === ANIMATED HEAD + EARS + EXPRESSIONS === */}
        <g transform={`translate(0, ${headBobY}) rotate(${headTilt} 12 12)`}>
          {/* Left ear */}
          <rect x="6" y={3 + leftEarDy} width="1" height="1" fill="#949DA9" />
          <rect x="7" y={3 + leftEarDy} width="1" height="1" fill="#58606E" />
          <rect x="6" y={4 + leftEarDy} width="1" height="2" fill="#58606E" />
          <rect x="7" y={4 + leftEarDy} width="1" height="2" fill="#383F4D" />
          <rect x="8" y={4 + leftEarDy} width="1" height="1" fill="#58606E" />
          <rect x="8" y={5 + leftEarDy} width="1" height="1" fill="#15171D" />
          <rect x="9" y={5 + leftEarDy} width="1" height="1" fill="#58606E" />

          {/* Right ear */}
          <rect x="17" y={3 + rightEarDy} width="1" height="1" fill="#949DA9" />
          <rect x="16" y={3 + rightEarDy} width="1" height="1" fill="#58606E" />
          <rect x="17" y={4 + rightEarDy} width="1" height="2" fill="#58606E" />
          <rect x="16" y={4 + rightEarDy} width="1" height="2" fill="#383F4D" />
          <rect x="15" y={4 + rightEarDy} width="1" height="1" fill="#58606E" />
          <rect x="15" y={5 + rightEarDy} width="1" height="1" fill="#15171D" />
          <rect x="14" y={5 + rightEarDy} width="1" height="1" fill="#58606E" />

          {/* Head pixels */}
          {HEAD_RECTS.map((r, idx) => (
            <rect key={`h-${idx}`} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
          ))}

          {/* Subtle whiskers */}
          <rect x="3" y="10" width="2" height="1" fill="#A8B0B8" opacity="0.38" />
          <rect x="4" y="12" width="2" height="1" fill="#A8B0B8" opacity="0.28" />
          <rect x="19" y="10" width="2" height="1" fill="#A8B0B8" opacity="0.38" />
          <rect x="18" y="12" width="2" height="1" fill="#A8B0B8" opacity="0.28" />

          {/* === EXPRESSIVE EYES === */}
          {tapMood === "purr" ? (
            <>
              {/* Happy ^ ^ purring eyes + tiny cat smile */}
              <rect x="8" y="10" width="1" height="1" fill="#D6DCE2" />
              <rect x="9" y="9" width="1" height="1" fill="#F4F6F8" />
              <rect x="10" y="10" width="1" height="1" fill="#D6DCE2" />
              <rect x="13" y="10" width="1" height="1" fill="#D6DCE2" />
              <rect x="14" y="9" width="1" height="1" fill="#F4F6F8" />
              <rect x="15" y="10" width="1" height="1" fill="#D6DCE2" />
              {/* Cute tiny :3 mouth */}
              <rect x="10" y="12" width="1" height="1" fill="#949DA9" />
              <rect x="13" y="12" width="1" height="1" fill="#949DA9" />
            </>
          ) : blink ? (
            <>
              <rect x="8" y="10" width="3" height="1" fill="#949DA9" />
              <rect x="13" y="10" width="3" height="1" fill="#949DA9" />
            </>
          ) : tapMood === "curious" ? (
            <>
              {/* Bright starry-wide curious eyes */}
              <rect x="8" y="8" width="3" height="3" fill="#F4F6F8" />
              <rect x="9" y="9" width="1" height="1" fill="#0D0E11" />
              <rect x="8" y="8" width="1" height="1" fill="#FFFFFF" />
              <rect x="13" y="8" width="3" height="3" fill="#F4F6F8" />
              <rect x="14" y="9" width="1" height="1" fill="#0D0E11" />
              <rect x="13" y="8" width="1" height="1" fill="#FFFFFF" />
            </>
          ) : (
            <>
              {/* Left eye */}
              <rect x="8" y="9" width="3" height="2" fill={eyeBase} />
              <rect x="8" y="9" width="1" height="1" fill="#F4F6F8" />
              <rect x={9 + pupilDx} y="10" width="1" height="1" fill="#0D0E11" />

              {/* Right eye (happy ^ wink on wave tap) */}
              {tapMood === "wave" ? (
                <>
                  <rect x="13" y="10" width="1" height="1" fill="#D6DCE2" />
                  <rect x="14" y="9" width="1" height="1" fill="#F4F6F8" />
                  <rect x="15" y="10" width="1" height="1" fill="#D6DCE2" />
                </>
              ) : (
                <>
                  <rect x="13" y="9" width="3" height="2" fill={eyeBase} />
                  <rect x="13" y="9" width="1" height="1" fill="#F4F6F8" />
                  <rect x={14 + pupilDx} y="10" width="1" height="1" fill="#0D0E11" />
                </>
              )}
            </>
          )}
        </g>

        {/* === FLOATING TAP & THINKING PIXEL EFFECTS === */}
        {tapMood === "purr" && (
          <g>
            {/* Crisp silver pixel sparkle + */}
            <rect x="21" y="4" width="1" height="3" fill="#F4F6F8" />
            <rect x="20" y="5" width="3" height="1" fill="#F4F6F8" />
            <rect x="2" y="5" width="1" height="1" fill="#D6DCE2" />
            <rect x="25" y="8" width="1" height="1" fill="#A8B0B8" />
          </g>
        )}
        {tapMood === "wave" && (
          <g>
            {/* Tiny pixel chirp/note */}
            <rect x="21" y="4" width="2" height="1" fill="#F4F6F8" />
            <rect x="21" y="5" width="1" height="2" fill="#D6DCE2" />
            <rect x="20" y="7" width="2" height="1" fill="#F4F6F8" />
          </g>
        )}
        {tapMood === "curious" && (
          <g>
            {/* Tiny pixel ? above right ear */}
            <rect x="21" y="3" width="2" height="1" fill="#F4F6F8" />
            <rect x="23" y="4" width="1" height="1" fill="#F4F6F8" />
            <rect x="22" y="5" width="1" height="1" fill="#D6DCE2" />
            <rect x="22" y="7" width="1" height="1" fill="#F4F6F8" />
          </g>
        )}
        {state === "thinking" && tapMood === "none" && (
          <g>
            <rect x={21 + tailFrame} y="6" width="1" height="1" fill="#F4F6F8" />
            <rect x={23 + ((tailFrame + 1) % 3)} y="4" width="1" height="1" fill="#A8B0B8" />
          </g>
        )}
      </svg>
    </button>
  );
}
