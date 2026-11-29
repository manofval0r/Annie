import { useEffect, useRef, useState } from "react";

interface AnnieMascotProps {
  size?: number;
  className?: string;
  state?: "idle" | "thinking" | "alert";
  interactive?: boolean;
}

const PALETTE: Record<string, string> = {
  O: "#58606E", // crisp gunmetal rim (separates obsidian fur without harsh white chalk)
  H: "#949DA9", // brushed chrome top-edge specular
  B: "#15171D", // deep obsidian fur
  S: "#222630", // carbon charcoal shading (chest, cheek, haunch)
  M: "#383F4D", // inner ear & paw highlight
  N: "#8E97A4", // tiny silver nose
};

// 32x32 sitting pixel cat body (head + torso + paws; ears & eyes & tail animated separately)
const CAT_BODY_GRID: string[] = [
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
  "........OOBBBBOO................", // 14 neck top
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
  ".......OBSBSBBBBBBBBO...........", // 25
  ".......OBSMBSBMBBBBBO...........", // 26 front leg paws
  "......OBMMOBMMOBBBBBO...........", // 27 tucked paws
  "......OOOOOOOOOOOOOOO...........", // 28 base
  "................................", // 29
  "................................", // 30
  "................................", // 31
];

// 3-frame smooth curled S-tail (anchored at haunch x=20, y=26..27)
const TAIL_FRAMES: Array<Array<[number, number, string]>> = [
  // Frame 0: graceful relaxed S-curl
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
  // Frame 1: gentle sway outward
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
  // Frame 2: gentle sway inward & perked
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

const STATIC_BODY_RECTS = renderGridRects(CAT_BODY_GRID);

/**
 * 32x32 2D pixelated sitting cat companion in Obsidian & Brushed Chrome.
 * Friendly luminous eyes with glossy catchlight (no harsh vertical slit),
 * subtle gunmetal rim lighting, cursor-tracking pupils, 3-frame curled tail sway,
 * periodic blink, and click happy-wink + ear twitch.
 */
export function AnnieMascot({
  size = 44,
  className = "",
  state = "idle",
  interactive = true,
}: AnnieMascotProps) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const winkTimerRef = useRef<number | null>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blink, setBlink] = useState(false);
  const [wink, setWink] = useState(false);
  const [tailFrame, setTailFrame] = useState(0);

  useEffect(() => {
    return () => {
      if (winkTimerRef.current !== null) window.clearTimeout(winkTimerRef.current);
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
    }, 4400);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, []);

  // Tail sway animation (calm in idle, lively when thinking)
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const ms = state === "thinking" ? 230 : 900;
    const id = window.setInterval(() => setTailFrame((f) => (f + 1) % 3), ms);
    return () => window.clearInterval(id);
  }, [state]);

  const handleClick = () => {
    if (!interactive) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (winkTimerRef.current !== null) window.clearTimeout(winkTimerRef.current);
    setWink(true);
    setTailFrame((f) => (f + 1) % 3);
    winkTimerRef.current = window.setTimeout(() => {
      winkTimerRef.current = null;
      setWink(false);
    }, 320);
  };

  const earOffset = wink ? 1 : state === "alert" ? -1 : 0;
  const eyeBase = state === "alert" ? "#F4F6F8" : "#D6DCE2";
  const pupilDx = state === "thinking" ? (tailFrame === 1 ? 1 : 0) : gaze.x;
  const pupilY = 10; // sits on lower half so top crescent stays bright and friendly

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
        {/* Subtle ground shadow */}
        <rect x="6" y="29" width="16" height="1" fill="#A8B0B8" opacity="0.22" />

        {/* === POINTED CAT EARS (left ear twitches on click, both perk on alert) === */}
        {/* Left ear */}
        <rect x="6" y={3 + earOffset} width="1" height="1" fill="#949DA9" />
        <rect x="7" y={3 + earOffset} width="1" height="1" fill="#58606E" />
        <rect x="6" y={4 + earOffset} width="1" height="2" fill="#58606E" />
        <rect x="7" y={4 + earOffset} width="1" height="2" fill="#383F4D" />
        <rect x="8" y={4 + earOffset} width="1" height="1" fill="#58606E" />
        <rect x="8" y={5 + earOffset} width="1" height="1" fill="#15171D" />
        <rect x="9" y={5 + earOffset} width="1" height="1" fill="#58606E" />

        {/* Right ear */}
        <rect x="17" y={3 + (state === "alert" ? -1 : 0)} width="1" height="1" fill="#949DA9" />
        <rect x="16" y={3 + (state === "alert" ? -1 : 0)} width="1" height="1" fill="#58606E" />
        <rect x="17" y={4 + (state === "alert" ? -1 : 0)} width="1" height="2" fill="#58606E" />
        <rect x="16" y={4 + (state === "alert" ? -1 : 0)} width="1" height="2" fill="#383F4D" />
        <rect x="15" y={4 + (state === "alert" ? -1 : 0)} width="1" height="1" fill="#58606E" />
        <rect x="15" y={5 + (state === "alert" ? -1 : 0)} width="1" height="1" fill="#15171D" />
        <rect x="14" y={5 + (state === "alert" ? -1 : 0)} width="1" height="1" fill="#58606E" />

        {/* === SITTING CAT BODY === */}
        {STATIC_BODY_RECTS.map((r, idx) => (
          <rect key={idx} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
        ))}

        {/* Subtle metallic whiskers */}
        <rect x="3" y="10" width="2" height="1" fill="#A8B0B8" opacity="0.35" />
        <rect x="4" y="12" width="2" height="1" fill="#A8B0B8" opacity="0.28" />
        <rect x="19" y="10" width="2" height="1" fill="#A8B0B8" opacity="0.35" />
        <rect x="18" y="12" width="2" height="1" fill="#A8B0B8" opacity="0.28" />

        {/* === FRIENDLY EXPRESSIVE CAT EYES === */}
        {blink ? (
          <>
            {/* Soft closed blink */}
            <rect x="8" y="10" width="3" height="1" fill="#949DA9" />
            <rect x="13" y="10" width="3" height="1" fill="#949DA9" />
          </>
        ) : (
          <>
            {/* Left eye: continuous bright top crescent + soft 1x1 pupil + crisp white catchlight */}
            <rect x="8" y="9" width="3" height="2" fill={eyeBase} />
            <rect x="8" y="9" width="1" height="1" fill="#F4F6F8" />
            <rect x={9 + pupilDx} y={pupilY} width="1" height="1" fill="#0D0E11" />

            {/* Right eye (happy ^ wink on click) */}
            {wink ? (
              <>
                <rect x="13" y="10" width="1" height="1" fill="#D6DCE2" />
                <rect x="14" y="9" width="1" height="1" fill="#F4F6F8" />
                <rect x="15" y="10" width="1" height="1" fill="#D6DCE2" />
              </>
            ) : (
              <>
                <rect x="13" y="9" width="3" height="2" fill={eyeBase} />
                <rect x="13" y="9" width="1" height="1" fill="#F4F6F8" />
                <rect x={14 + pupilDx} y={pupilY} width="1" height="1" fill="#0D0E11" />
              </>
            )}
          </>
        )}

        {/* === ANIMATED CURLED PIXEL TAIL (3 frames) === */}
        {TAIL_FRAMES[tailFrame].map(([x, y, code], idx) => (
          <rect key={`t-${idx}`} x={x} y={y} width="1" height="1" fill={PALETTE[code]} />
        ))}

        {/* Subtle thinking dots */}
        {state === "thinking" && (
          <>
            <rect x={21 + tailFrame} y="6" width="1" height="1" fill="#F4F6F8" />
            <rect x={23 + ((tailFrame + 1) % 3)} y="4" width="1" height="1" fill="#A8B0B8" />
          </>
        )}
      </svg>
    </button>
  );
}
