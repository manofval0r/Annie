import { useEffect, useRef, useState } from "react";

interface AnnieMascotProps {
  size?: number;
  className?: string;
  state?: "idle" | "thinking" | "alert";
  interactive?: boolean;
}

/**
 * Refined 16x16 2D pixelated companion glyph for Annie.
 * Features stepped pixel silhouette, ear-node accents, subtle specular eye glints,
 * pointer-tracking gaze, natural blinking, click wink, and thinking scanline.
 */
export function AnnieMascot({
  size = 36,
  className = "",
  state = "idle",
  interactive = true,
}: AnnieMascotProps) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const winkTimerRef = useRef<number | null>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blink, setBlink] = useState(false);
  const [wink, setWink] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    return () => {
      if (winkTimerRef.current !== null) window.clearTimeout(winkTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !interactive) return;

    const onMove = (e: PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 240));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 240));
      setGaze({ x: Math.round(dx * 2) * 0.35, y: Math.round(dy * 2) * 0.35 });
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [interactive]);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    let blinkTimeout: number | undefined;
    const interval = window.setInterval(() => {
      setBlink(true);
      blinkTimeout = window.setTimeout(() => setBlink(false), 130);
    }, 4000);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || state !== "thinking") return;
    const id = window.setInterval(() => setTick((t) => (t + 1) % 6), 160);
    return () => window.clearInterval(id);
  }, [state]);

  const handleClick = () => {
    if (!interactive) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (winkTimerRef.current !== null) window.clearTimeout(winkTimerRef.current);
    setWink(true);
    winkTimerRef.current = window.setTimeout(() => {
      winkTimerRef.current = null;
      setWink(false);
    }, 260);
  };

  const border = state === "alert" ? "#F4F6F8" : "#D6DCE2";
  const eyeXLeft = 5 + gaze.x;
  const eyeXRight = 10 + gaze.x;
  const eyeY = 6 + gaze.y;

  return (
    <button
      ref={ref}
      type="button"
      disabled={!interactive}
      onClick={handleClick}
      aria-label="Annie pixel glyph"
      style={{ width: size, height: size }}
      className={`group relative grid shrink-0 place-items-center rounded-xl transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8] ${
        interactive ? "cursor-pointer hover:scale-105 active:scale-90" : "cursor-default"
      } ${className}`}
    >
      <svg
        viewBox="0 0 16 16"
        width={size}
        height={size}
        shapeRendering="crispEdges"
        className="overflow-visible"
        aria-hidden="true"
      >
        {/* Top antenna */}
        <rect x="7" y="0" width="2" height="1" fill="#F4F6F8" />
        <rect x="7" y="1" width="2" height="1" fill="#A8B0B8" />

        {/* Stepped rounded-pixel outer shell */}
        <rect x="4" y="2" width="8" height="1" fill={border} />
        <rect x="3" y="3" width="1" height="1" fill={border} />
        <rect x="12" y="3" width="1" height="1" fill={border} />
        <rect x="2" y="4" width="1" height="7" fill={border} />
        <rect x="13" y="4" width="1" height="7" fill={border} />
        <rect x="3" y="11" width="1" height="1" fill={border} />
        <rect x="12" y="11" width="1" height="1" fill={border} />
        <rect x="4" y="12" width="8" height="1" fill={border} />

        {/* Side ear nodes */}
        <rect x="1" y="6" width="1" height="3" fill="#A8B0B8" />
        <rect x="14" y="6" width="1" height="3" fill="#A8B0B8" />

        {/* Inner charcoal bezel + obsidian visor */}
        <rect x="4" y="3" width="8" height="9" fill="#1A1C20" />
        <rect x="3" y="4" width="10" height="7" fill="#0D0E11" />
        {/* Subtle top visor highlight */}
        <rect x="4" y="4" width="8" height="1" fill="#1A1C20" />

        {/* Interactive eyes or thinking scanner */}
        {state === "thinking" ? (
          <>
            <rect x={4 + tick} y="7" width="2" height="1" fill="#F4F6F8" />
            <rect x={4 + ((tick + 2) % 6)} y="7" width="1" height="1" fill="#A8B0B8" />
            <rect x={4 + ((tick + 3) % 6)} y="7" width="1" height="1" fill="#A8B0B8" opacity="0.45" />
          </>
        ) : (
          <>
            {/* Left eye (2x2 with glint when open) */}
            {blink ? (
              <rect x={eyeXLeft} y="7" width="2" height="1" fill="#D6DCE2" />
            ) : (
              <>
                <rect x={eyeXLeft} y={eyeY} width="2" height="2" fill="#D6DCE2" />
                <rect x={eyeXLeft} y={eyeY} width="1" height="1" fill="#F4F6F8" />
              </>
            )}

            {/* Right eye (winks on click) */}
            {blink || wink ? (
              <rect x={eyeXRight} y="7" width="2" height="1" fill="#F4F6F8" />
            ) : (
              <>
                <rect x={eyeXRight} y={eyeY} width="2" height="2" fill="#D6DCE2" />
                <rect x={eyeXRight} y={eyeY} width="1" height="1" fill="#F4F6F8" />
              </>
            )}

            {/* Stepped pixel smile */}
            <rect x="6" y="10" width="4" height="1" fill={wink ? "#F4F6F8" : "#A8B0B8"} opacity={wink ? 1 : 0.75} />
          </>
        )}

        {/* Ground shadow */}
        <rect x="5" y="14" width="6" height="1" fill="#A8B0B8" opacity="0.35" />
      </svg>
    </button>
  );
}
