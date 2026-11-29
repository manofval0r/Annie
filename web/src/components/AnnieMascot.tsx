import { useEffect, useRef, useState } from "react";

interface AnnieMascotProps {
  size?: number;
  className?: string;
  state?: "idle" | "thinking" | "alert";
  interactive?: boolean;
}

type CatBehavior = "walk" | "sit" | "stretch" | "pounce" | "sleep";

const P = {
  O: "#5A6372", // crisp gunmetal rim
  H: "#9CA6B4", // brushed chrome highlight
  B: "#15171D", // obsidian fur
  S: "#232732", // carbon charcoal shading
  M: "#3A4252", // inner ear / paw pad
  W: "#F4F6F8", // metallic white catchlight
  E: "#D6DCE2", // luminous silver eye
  K: "#0D0E11", // pupil
};

/**
 * Side-profile 32x24 animated pixel cat SVG with true 4-frame leg walk cycle,
 * stretch, pounce, sit, and sleep poses. Faces right by default; flip with scaleX(-1).
 */
function SideCatSvg({
  pose,
  frame,
  blink,
  facingLeft,
  size = 56,
}: {
  pose: CatBehavior;
  frame: number;
  blink: boolean;
  facingLeft: boolean;
  size?: number;
}) {
  const stepBob = pose === "walk" && (frame === 1 || frame === 3) ? -1 : 0;
  const tailShift = frame % 2 === 0 ? 0 : 1;

  return (
    <svg
      viewBox="0 0 32 24"
      width={size}
      height={Math.round((size * 24) / 32)}
      shapeRendering="crispEdges"
      style={{ transform: facingLeft ? "scaleX(-1)" : undefined }}
      className="overflow-visible"
      aria-hidden="true"
    >
      {/* Ground shadow */}
      <rect
        x={pose === "pounce" ? 9 : 7}
        y="22"
        width={pose === "pounce" ? 14 : 18}
        height="1"
        fill="#A8B0B8"
        opacity={pose === "pounce" ? 0.14 : 0.24}
      />

      {pose === "sleep" ? (
        /* === COZY CURLED SLEEPING CAT === */
        <g>
          {/* Curled body loaf */}
          <rect x="8" y="15" width="15" height="1" fill={P.O} />
          <rect x="7" y="16" width="1" height="5" fill={P.O} />
          <rect x="23" y="16" width="1" height="5" fill={P.O} />
          <rect x="8" y="16" width="15" height="5" fill={P.B} />
          <rect x="9" y="16" width="8" height="2" fill={P.S} />
          <rect x="10" y="15" width="5" height="1" fill={P.H} />
          {/* Tail wrapped around front */}
          <rect x="8" y="21" width="15" height="1" fill={P.O} />
          <rect x="9" y="20" width="9" height="1" fill={P.S} />
          <rect x="18" y="20" width="3" height="1" fill={P.M} />
          {/* Tucked head + ears */}
          <rect x="19" y="13" width="2" height="2" fill={P.O} />
          <rect x="20" y="14" width="1" height="1" fill={P.M} />
          <rect x="23" y="13" width="2" height="2" fill={P.O} />
          <rect x="23" y="14" width="1" height="1" fill={P.M} />
          <rect x="18" y="15" width="8" height="5" fill={P.B} />
          <rect x="25" y="15" width="1" height="5" fill={P.O} />
          {/* Closed peaceful eye */}
          <rect x="21" y="17" width="3" height="1" fill={P.H} />
          {/* Floating z Z */}
          <rect x={25 + tailShift} y={9 - tailShift} width="2" height="1" fill={P.E} opacity="0.85" />
          <rect x={26 + tailShift} y={10 - tailShift} width="1" height="1" fill={P.E} opacity="0.85" />
          <rect x={25 + tailShift} y={11 - tailShift} width="2" height="1" fill={P.E} opacity="0.85" />
        </g>
      ) : pose === "stretch" ? (
        /* === CLASSIC ARCHED DOWNWARD CAT STRETCH === */
        <g>
          {/* High tail */}
          <rect x="6" y="4" width="2" height="1" fill={P.H} />
          <rect x="5" y="5" width="1" height="5" fill={P.O} />
          <rect x="6" y="5" width="1" height="6" fill={P.B} />
          <rect x="7" y="6" width="1" height="5" fill={P.O} />
          {/* High hips & sloped back */}
          <rect x="7" y="10" width="6" height="1" fill={P.O} />
          <rect x="8" y="10" width="3" height="1" fill={P.H} />
          <rect x="6" y="11" width="1" height="5" fill={P.O} />
          <rect x="7" y="11" width="7" height="5" fill={P.B} />
          <rect x="8" y="12" width="4" height="3" fill={P.S} />
          <rect x="13" y="12" width="5" height="4" fill={P.B} />
          <rect x="13" y="11" width="4" height="1" fill={P.O} />
          <rect x="17" y="13" width="4" height="4" fill={P.B} />
          {/* Back legs standing tall */}
          <rect x="7" y="16" width="1" height="6" fill={P.O} />
          <rect x="8" y="16" width="2" height="5" fill={P.B} />
          <rect x="10" y="16" width="1" height="6" fill={P.O} />
          <rect x="8" y="21" width="3" height="1" fill={P.M} />
          {/* Low head + happy closed stretch eyes */}
          <rect x="20" y="11" width="1" height="2" fill={P.H} />
          <rect x="21" y="12" width="1" height="1" fill={P.M} />
          <rect x="24" y="11" width="1" height="2" fill={P.H} />
          <rect x="19" y="13" width="7" height="5" fill={P.B} />
          <rect x="19" y="13" width="7" height="1" fill={P.O} />
          <rect x="26" y="14" width="1" height="4" fill={P.O} />
          <rect x="22" y="15" width="3" height="1" fill={P.W} />
          {/* Extended front paws stretching forward */}
          <rect x="21" y="19" width="7" height="2" fill={P.B} />
          <rect x="21" y="18" width="7" height="1" fill={P.O} />
          <rect x="26" y="20" width="3" height="1" fill={P.H} />
          <rect x="21" y="21" width="8" height="1" fill={P.O} />
        </g>
      ) : (
        /* === WALK / SIT / POUNCE CAT === */
        <g transform={`translate(0, ${pose === "pounce" ? -3 : stepBob})`}>
          {/* Curved animated tail */}
          <rect x={4 + tailShift} y="5" width="3" height="1" fill={P.H} />
          <rect x={3 + tailShift} y="6" width="1" height="2" fill={P.O} />
          <rect x={6 + tailShift} y="6" width="1" height="4" fill={P.O} />
          <rect x={5 + tailShift} y="6" width="1" height="5" fill={P.B} />
          <rect x={6 + tailShift} y="10" width="2" height="3" fill={P.B} />
          <rect x={5 + tailShift} y="10" width="1" height="3" fill={P.O} />
          <rect x={7 + tailShift} y="12" width="2" height="2" fill={P.S} />

          {/* Sleek horizontal torso */}
          <rect x="9" y="11" width="11" height="1" fill={P.O} />
          <rect x="11" y="11" width="5" height="1" fill={P.H} />
          <rect x="8" y="12" width="1" height="5" fill={P.O} />
          <rect x="9" y="12" width="12" height="5" fill={P.B} />
          <rect x="10" y="12" width="6" height="2" fill={P.S} />
          <rect x="18" y="13" width="3" height="3" fill={P.S} />
          <rect x="9" y="17" width="12" height="1" fill={P.O} />

          {/* === 4 REAL ANIMATED LEGS === */}
          {pose === "pounce" ? (
            /* Playful pounce: front paws leaping forward, back legs kicking! */
            <>
              {/* Back legs kicking back */}
              <rect x="7" y="17" width="2" height="3" fill={P.B} />
              <rect x="6" y="19" width="2" height="2" fill={P.O} />
              <rect x="10" y="17" width="2" height="3" fill={P.S} />
              {/* Front paws reaching out playfully */}
              <rect x="20" y="16" width="4" height="2" fill={P.B} />
              <rect x="23" y="16" width="2" height="2" fill={P.H} />
              <rect x="19" y="18" width="4" height="1" fill={P.O} />
            </>
          ) : pose === "sit" ? (
            /* Seated legs with gentle paw tap */
            <>
              <rect x="9" y="17" width="4" height="4" fill={P.B} />
              <rect x="8" y="17" width="1" height="4" fill={P.O} />
              <rect x="9" y="21" width="5" height="1" fill={P.O} />
              <rect x="17" y="17" width="3" height="4" fill={P.B} />
              <rect x="16" y="17" width="1" height="4" fill={P.O} />
              <rect x="20" y="17" width="1" height="4" fill={P.O} />
              <rect x="17" y={21 - (frame % 2)} width="4" height="1" fill={frame % 2 ? P.H : P.M} />
            </>
          ) : frame === 0 ? (
            /* Walk frame 0: wide stride */
            <>
              {/* Back-left far back */}
              <rect x="8" y="17" width="2" height="4" fill={P.S} />
              <rect x="7" y="20" width="2" height="2" fill={P.O} />
              {/* Back-right slightly forward */}
              <rect x="11" y="17" width="2" height="4" fill={P.B} />
              <rect x="11" y="21" width="3" height="1" fill={P.M} />
              {/* Front-left back */}
              <rect x="16" y="17" width="2" height="4" fill={P.S} />
              <rect x="16" y="21" width="2" height="1" fill={P.O} />
              {/* Front-right reaching forward */}
              <rect x="19" y="17" width="2" height="4" fill={P.B} />
              <rect x="20" y="20" width="2" height="2" fill={P.H} />
            </>
          ) : frame === 1 ? (
            /* Walk frame 1: passing mid-stride */
            <>
              <rect x="10" y="17" width="2" height="4" fill={P.B} />
              <rect x="10" y="21" width="3" height="1" fill={P.M} />
              <rect x="12" y="17" width="2" height="3" fill={P.S} />
              <rect x="17" y="17" width="2" height="4" fill={P.B} />
              <rect x="17" y="21" width="3" height="1" fill={P.M} />
              <rect x="19" y="17" width="2" height="3" fill={P.S} />
            </>
          ) : frame === 2 ? (
            /* Walk frame 2: opposite stride */
            <>
              {/* Back-right reaching forward */}
              <rect x="12" y="17" width="2" height="4" fill={P.B} />
              <rect x="13" y="20" width="2" height="2" fill={P.H} />
              {/* Back-left trailing */}
              <rect x="9" y="17" width="2" height="4" fill={P.S} />
              <rect x="8" y="21" width="2" height="1" fill={P.O} />
              {/* Front-right pushing off */}
              <rect x="17" y="17" width="2" height="4" fill={P.B} />
              <rect x="16" y="21" width="3" height="1" fill={P.O} />
              {/* Front-left reaching forward */}
              <rect x="20" y="17" width="2" height="4" fill={P.S} />
              <rect x="21" y="20" width="2" height="2" fill={P.M} />
            </>
          ) : (
            /* Walk frame 3: passing gather */
            <>
              <rect x="9" y="17" width="2" height="4" fill={P.B} />
              <rect x="9" y="21" width="3" height="1" fill={P.M} />
              <rect x="11" y="17" width="2" height="3" fill={P.S} />
              <rect x="18" y="17" width="2" height="4" fill={P.B} />
              <rect x="18" y="21" width="3" height="1" fill={P.M} />
              <rect x="16" y="17" width="2" height="3" fill={P.S} />
            </>
          )}

          {/* === HEAD + POINTED EARS + EXPRESSIVE EYES === */}
          {/* Back ear */}
          <rect x="19" y="4" width="1" height="2" fill={P.H} />
          <rect x="20" y="5" width="1" height="2" fill={P.M} />
          {/* Front ear */}
          <rect x="24" y="4" width="1" height="2" fill={P.H} />
          <rect x="23" y="5" width="1" height="2" fill={P.M} />
          {/* Head shape */}
          <rect x="19" y="6" width="6" height="1" fill={P.O} />
          <rect x="20" y="6" width="4" height="1" fill={P.H} />
          <rect x="18" y="7" width="1" height="6" fill={P.O} />
          <rect x="19" y="7" width="7" height="6" fill={P.B} />
          <rect x="26" y="7" width="1" height="5" fill={P.O} />
          <rect x="20" y="13" width="6" height="1" fill={P.O} />
          {/* Tiny silver nose */}
          <rect x="26" y="10" width="1" height="1" fill={P.H} />
          {/* Whiskers */}
          <rect x="27" y="10" width="2" height="1" fill="#A8B0B8" opacity="0.4" />
          <rect x="27" y="12" width="2" height="1" fill="#A8B0B8" opacity="0.3" />

          {/* Expressive eye */}
          {pose === "pounce" ? (
            /* Joyful ^ eye + sparkles */
            <>
              <rect x="22" y="10" width="1" height="1" fill={P.E} />
              <rect x="23" y="9" width="1" height="1" fill={P.W} />
              <rect x="24" y="10" width="1" height="1" fill={P.E} />
              <rect x="27" y="3" width="1" height="3" fill={P.W} />
              <rect x="26" y="4" width="3" height="1" fill={P.W} />
            </>
          ) : blink ? (
            <rect x="22" y="9" width="3" height="1" fill={P.H} />
          ) : (
            <>
              <rect x="22" y="8" width="3" height="2" fill={P.E} />
              <rect x="22" y="8" width="1" height="1" fill={P.W} />
              <rect x="24" y="9" width="1" height="1" fill={P.K} />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

/**
 * Interactive Roaming Pixel Cat Stage:
 * Walks across the track with a real 4-legged stride cycle, pauses to stretch,
 * sits, naps, bats a rolling silver pixel yarn ball, and trots toward wherever you click!
 */
export function RoamingPixelCat({
  busy = false,
  compact = false,
  className = "",
}: {
  busy?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [xPct, setXPct] = useState(46);
  const [facingLeft, setFacingLeft] = useState(false);
  const [pose, setPose] = useState<CatBehavior>("walk");
  const [frame, setFrame] = useState(0);
  const [blink, setBlink] = useState(false);
  const [ballPct, setBallPct] = useState(68);
  const targetRef = useRef<number | null>(null);
  const reducedRef = useRef(false);

  useEffect(() => {
    reducedRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedRef.current) {
      setPose("sit");
      return;
    }

    // Blink timer
    let blinkTimer: number | undefined;
    const blinkInt = window.setInterval(() => {
      setBlink(true);
      blinkTimer = window.setTimeout(() => setBlink(false), 140);
    }, 3900);

    // Leg & animation frame ticker
    const frameInt = window.setInterval(() => {
      setFrame((f) => (f + 1) % 4);
    }, busy ? 130 : 190);

    return () => {
      window.clearInterval(blinkInt);
      window.clearInterval(frameInt);
      if (blinkTimer) window.clearTimeout(blinkTimer);
    };
  }, [busy]);

  // Autonomous walking / stretching / playing / napping state machine
  useEffect(() => {
    if (reducedRef.current) return;
    let poseTimer = 0;

    const tick = window.setInterval(() => {
      poseTimer += 1;

      setXPct((curX) => {
        // If user clicked a target, trot right over to it!
        if (targetRef.current !== null) {
          const diff = targetRef.current - curX;
          if (Math.abs(diff) < 3) {
            targetRef.current = null;
            setPose("pounce");
            setBallPct((b) => (diff >= 0 ? Math.min(90, curX + 14) : Math.max(10, curX - 14)));
            poseTimer = 0;
            return curX;
          }
          setPose("walk");
          setFacingLeft(diff < 0);
          return curX + Math.sign(diff) * 2.4;
        }

        // Autonomous playful behavior
        if (busy) {
          setPose("walk");
          const next = curX + (facingLeft ? -1.8 : 1.8);
          if (next > 84) setFacingLeft(true);
          if (next < 12) setFacingLeft(false);
          return Math.max(10, Math.min(86, next));
        }

        if (pose === "pounce" && poseTimer > 9) {
          setPose("walk");
          poseTimer = 0;
        } else if (pose === "stretch" && poseTimer > 16) {
          setPose("walk");
          poseTimer = 0;
        } else if (pose === "sit" && poseTimer > 20) {
          setPose(poseTimer % 2 === 0 ? "stretch" : "walk");
          poseTimer = 0;
        } else if (pose === "sleep" && poseTimer > 32) {
          setPose("stretch");
          poseTimer = 0;
        } else if (pose === "walk") {
          const step = facingLeft ? -1.3 : 1.3;
          const next = curX + step;
          // Bat the pixel yarn ball if cat walks into it!
          if (Math.abs(next - ballPct) < 5) {
            setPose("pounce");
            setBallPct(facingLeft ? Math.max(8, next - 18) : Math.min(92, next + 18));
            poseTimer = 0;
            return curX;
          }
          if (next > 84) {
            setFacingLeft(true);
            if (poseTimer > 24) {
              setPose("sit");
              poseTimer = 0;
            }
          } else if (next < 12) {
            setFacingLeft(false);
            if (poseTimer > 24) {
              setPose("stretch");
              poseTimer = 0;
            }
          } else if (poseTimer > 42) {
            setPose(Math.random() > 0.45 ? "stretch" : "sleep");
            poseTimer = 0;
          }
          return Math.max(10, Math.min(86, next));
        }
        return curX;
      });
    }, 110);

    return () => window.clearInterval(tick);
  }, [busy, pose, facingLeft, ballPct]);

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const clickPct = Math.max(10, Math.min(86, ((e.clientX - rect.left) / rect.width) * 100));
    if (Math.abs(clickPct - xPct) < 10) {
      // Tapped right on the cat -> instant joyful pounce & bat yarn!
      setPose("pounce");
      setBallPct((b) => (b > 50 ? Math.max(12, xPct - 20) : Math.min(88, xPct + 20)));
      targetRef.current = null;
    } else {
      // Clicked elsewhere on the track -> cat trots over and pounces!
      targetRef.current = clickPct;
      setBallPct(clickPct);
      setPose("walk");
    }
  };

  const catSize = compact ? 44 : 68;

  return (
    <div
      ref={stageRef}
      onClick={handleStageClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setPose("pounce");
          setBallPct((b) => (b > 50 ? 22 : 78));
        }
      }}
      aria-label="Interactive Annie pixel cat playground — click to play"
      title="Tap anywhere to play with Annie"
      className={`relative w-full cursor-pointer select-none overflow-visible ${
        compact ? "h-10" : "h-20 max-w-md"
      } ${className}`}
    >
      {/* Subtle chrome floor track */}
      {!compact && (
        <div className="absolute bottom-1 left-4 right-4 h-px bg-gradient-to-r from-transparent via-[#A8B0B8]/25 to-transparent" />
      )}

      {/* Playable rolling silver pixel yarn ball */}
      <div
        className="pointer-events-none absolute bottom-1.5 transition-all duration-500 ease-out"
        style={{ left: `${ballPct}%`, transform: "translateX(-50%)" }}
      >
        <svg viewBox="0 0 6 6" width={compact ? 9 : 12} height={compact ? 9 : 12} shapeRendering="crispEdges" aria-hidden="true">
          <rect x="2" y="1" width="2" height="4" fill="#A8B0B8" />
          <rect x="1" y="2" width="4" height="2" fill="#D6DCE2" />
          <rect x="2" y="2" width="1" height="1" fill="#F4F6F8" />
        </svg>
      </div>

      {/* Walking, stretching, pouncing cat */}
      <div
        className="pointer-events-none absolute bottom-0.5 transition-[left] duration-100 ease-linear"
        style={{ left: `${xPct}%`, transform: "translateX(-50%)" }}
      >
        <SideCatSvg pose={pose} frame={frame} blink={blink} facingLeft={facingLeft} size={catSize} />
      </div>
    </div>
  );
}

/**
 * Compact AnnieMascot for sidebar / mobile header / thinking indicator.
 * Uses the animated side-profile cat (walks while thinking, sits/stretches/pounces on tap!).
 */
export function AnnieMascot({
  size = 44,
  className = "",
  state = "idle",
  interactive = true,
}: AnnieMascotProps) {
  const [frame, setFrame] = useState(0);
  const [blink, setBlink] = useState(false);
  const [tapPose, setTapPose] = useState<CatBehavior | null>(null);
  const tapTimerRef = useRef<number | null>(null);
  const tapCountRef = useRef(0);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ms = state === "thinking" ? 150 : 520;
    const id = window.setInterval(() => setFrame((f) => (f + 1) % 4), ms);
    let blinkTimeout: number | undefined;
    const blinkId = window.setInterval(() => {
      setBlink(true);
      blinkTimeout = window.setTimeout(() => setBlink(false), 140);
    }, 4200);
    return () => {
      window.clearInterval(id);
      window.clearInterval(blinkId);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, [state]);

  const handleClick = () => {
    if (!interactive) return;
    if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
    const cycle: CatBehavior[] = ["pounce", "stretch", "walk"];
    const next = cycle[tapCountRef.current % cycle.length];
    tapCountRef.current += 1;
    setTapPose(next);
    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      setTapPose(null);
    }, 1000);
  };

  const activePose: CatBehavior = tapPose ?? (state === "thinking" ? "walk" : "sit");

  return (
    <button
      type="button"
      disabled={!interactive}
      onClick={handleClick}
      aria-label="Annie pixel cat companion"
      style={{ width: size, height: size }}
      className={`group relative grid shrink-0 place-items-center rounded-xl transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8] ${
        interactive ? "cursor-pointer hover:scale-105 active:scale-95" : "cursor-default"
      } ${className}`}
    >
      <SideCatSvg pose={activePose} frame={frame} blink={blink} facingLeft={false} size={Math.round(size * 1.15)} />
    </button>
  );
}
