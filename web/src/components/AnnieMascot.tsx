import { useEffect, useRef, useState } from "react";

interface AnnieMascotProps {
  size?: number;
  className?: string;
  state?: "idle" | "thinking" | "alert";
  interactive?: boolean;
}

/**
 * 24x24 2D pixelated sitting cat companion in Obsidian & Brushed Chrome.
 * Interactive states:
 * - Cursor-tracking cat pupils
 * - Gentle 3-frame curled tail sway (faster swish when thinking, perked on alert)
 * - Natural periodic blink + click wink & ear twitch
 * - Respects prefers-reduced-motion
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
        y: dy > 0.45 ? 0.5 : dy < -0.45 ? -0.5 : 0,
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
      blinkTimeout = window.setTimeout(() => setBlink(false), 150);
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
    const ms = state === "thinking" ? 240 : 950;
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
    }, 300);
  };

  const rim = state === "alert" ? "#F4F6F8" : "#D6DCE2";
  const body = "#14161A";
  const shade = "#1E2127";
  const chrome = "#A8B0B8";
  const eyeLit = state === "alert" ? "#F4F6F8" : "#D6DCE2";
  const earOffset = wink ? 1 : 0;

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
        viewBox="0 0 24 24"
        width={size}
        height={size}
        shapeRendering="crispEdges"
        className="overflow-visible"
        aria-hidden="true"
      >
        {/* Ground shadow */}
        <rect x="4" y="22" width="15" height="1" fill={chrome} opacity="0.25" />

        {/* === EARS (left ear twitches slightly on click) === */}
        <rect x="4" y={2 + earOffset} width="1" height="3" fill={rim} />
        <rect x="5" y={2 + earOffset} width="1" height="1" fill={rim} />
        <rect x="6" y={3 + earOffset} width="1" height="1" fill={rim} />
        <rect x="5" y={3 + earOffset} width="1" height="2" fill={chrome} opacity="0.55" />

        <rect x="13" y="2" width="1" height="3" fill={rim} />
        <rect x="12" y="2" width="1" height="1" fill={rim} />
        <rect x="11" y="3" width="1" height="1" fill={rim} />
        <rect x="12" y="3" width="1" height="2" fill={chrome} opacity="0.55" />

        {/* === HEAD OUTLINE & FILL === */}
        <rect x="7" y="4" width="4" height="1" fill={rim} />
        <rect x="3" y="5" width="1" height="4" fill={rim} />
        <rect x="14" y="5" width="1" height="4" fill={rim} />
        <rect x="4" y="9" width="1" height="1" fill={rim} />
        <rect x="13" y="9" width="1" height="1" fill={rim} />
        <rect x="5" y="10" width="8" height="1" fill={rim} />

        {/* Head interior */}
        <rect x="4" y="5" width="10" height="4" fill={body} />
        <rect x="5" y="9" width="8" height="1" fill={body} />
        {/* Subtle forehead charcoal highlight */}
        <rect x="7" y="5" width="4" height="1" fill={shade} />

        {/* === EXPRESSIVE NARROW CAT EYES === */}
        {blink ? (
          <>
            <rect x="5" y="7" width="3" height="1" fill={chrome} />
            <rect x="10" y="7" width="3" height="1" fill={chrome} />
          </>
        ) : (
          <>
            {/* Left eye */}
            <rect x="5" y="6" width="3" height="2" fill={eyeLit} />
            <rect x={6 + (gaze.x > 0 ? 1 : gaze.x < 0 ? -1 : 0)} y={6 + (gaze.y > 0 ? 1 : 0)} width="1" height="2" fill="#0D0E11" />
            <rect x="5" y="6" width="1" height="1" fill="#F4F6F8" />

            {/* Right eye (winks on click) */}
            {wink ? (
              <rect x="10" y="7" width="3" height="1" fill="#F4F6F8" />
            ) : (
              <>
                <rect x="10" y="6" width="3" height="2" fill={eyeLit} />
                <rect x={11 + (gaze.x > 0 ? 1 : gaze.x < 0 ? -1 : 0)} y={6 + (gaze.y > 0 ? 1 : 0)} width="1" height="2" fill="#0D0E11" />
                <rect x="10" y="6" width="1" height="1" fill="#F4F6F8" />
              </>
            )}
          </>
        )}

        {/* Tiny pixel nose */}
        <rect x="8" y="8" width="2" height="1" fill={chrome} />

        {/* === SITTING CAT BODY & PAWS === */}
        {/* Neck & chest */}
        <rect x="6" y="11" width="1" height="3" fill={rim} />
        <rect x="12" y="11" width="1" height="1" fill={rim} />
        <rect x="13" y="12" width="1" height="2" fill={rim} />
        <rect x="14" y="14" width="1" height="2" fill={rim} />
        <rect x="15" y="16" width="1" height="5" fill={rim} />
        <rect x="5" y="14" width="1" height="7" fill={rim} />
        <rect x="5" y="21" width="11" height="1" fill={rim} />

        {/* Body fill */}
        <rect x="7" y="11" width="5" height="3" fill={body} />
        <rect x="6" y="14" width="8" height="2" fill={body} />
        <rect x="6" y="16" width="9" height="5" fill={body} />

        {/* Sleek chest & haunch shading */}
        <rect x="7" y="12" width="1" height="4" fill={shade} />
        <rect x="8" y="16" width="1" height="5" fill={shade} />
        <rect x="12" y="16" width="2" height="3" fill={shade} />
        {/* Paw dividers */}
        <rect x="7" y="20" width="1" height="1" fill={chrome} opacity="0.55" />
        <rect x="10" y="20" width="1" height="1" fill={chrome} opacity="0.55" />

        {/* === ANIMATED CURLED PIXEL TAIL (3 frames) === */}
        {tailFrame === 0 && (
          <>
            <rect x="16" y="20" width="2" height="1" fill={rim} />
            <rect x="18" y="18" width="1" height="2" fill={rim} />
            <rect x="19" y="15" width="1" height="3" fill={rim} />
            <rect x="18" y="13" width="1" height="2" fill={rim} />
            <rect x="17" y="10" width="1" height="3" fill={rim} />
            <rect x="18" y="9" width="3" height="1" fill={rim} />
            <rect x="21" y="10" width="1" height="2" fill={rim} />
            <rect x="20" y="12" width="1" height="1" fill={chrome} />
            {/* Inner tail body */}
            <rect x="18" y="15" width="1" height="3" fill={shade} />
            <rect x="18" y="10" width="2" height="1" fill={shade} />
          </>
        )}
        {tailFrame === 1 && (
          <>
            <rect x="16" y="20" width="2" height="1" fill={rim} />
            <rect x="18" y="18" width="1" height="2" fill={rim} />
            <rect x="19" y="14" width="1" height="4" fill={rim} />
            <rect x="18" y="11" width="1" height="3" fill={rim} />
            <rect x="19" y="9" width="3" height="1" fill={rim} />
            <rect x="22" y="10" width="1" height="2" fill={rim} />
            <rect x="21" y="12" width="1" height="1" fill={chrome} />
            <rect x="18" y="14" width="1" height="4" fill={shade} />
          </>
        )}
        {tailFrame === 2 && (
          <>
            <rect x="16" y="20" width="2" height="1" fill={rim} />
            <rect x="18" y="19" width="1" height="1" fill={rim} />
            <rect x="19" y="16" width="1" height="3" fill={rim} />
            <rect x="18" y="13" width="1" height="3" fill={rim} />
            <rect x="16" y="10" width="2" height="1" fill={rim} />
            <rect x="17" y="11" width="1" height="2" fill={rim} />
            <rect x="18" y="9" width="2" height="1" fill={rim} />
            <rect x="20" y="10" width="1" height="2" fill={chrome} />
            <rect x="18" y="16" width="1" height="3" fill={shade} />
          </>
        )}

        {/* Thinking indicator pixels above cat */}
        {state === "thinking" && (
          <>
            <rect x={16 + tailFrame} y="4" width="1" height="1" fill="#F4F6F8" />
            <rect x={18 + ((tailFrame + 1) % 3)} y="2" width="1" height="1" fill={chrome} />
          </>
        )}
      </svg>
    </button>
  );
}
