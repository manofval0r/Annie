import { useEffect, useRef, useState } from "react";

interface AnnieMascotProps {
  size?: number;
  className?: string;
  state?: "idle" | "thinking" | "alert";
  interactive?: boolean;
}

/**
 * Minimalist 2D pixelated companion glyph for Annie (16x16 crispEdges).
 * Designed as a sleek, pointed-ear nocturnal companion silhouette (non-robotic)
 * with cursor-tracking pixel eyes, natural blinking, click wink, and thinking orbit.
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
    }, 4100);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || state !== "thinking") return;
    const id = window.setInterval(() => setTick((t) => (t + 1) % 4), 170);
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

  const outline = state === "alert" ? "#F4F6F8" : "#D6DCE2";
  const eyeXLeft = 5 + gaze.x;
  const eyeXRight = 10 + gaze.x;
  const eyeY = 7 + gaze.y;

  return (
    <button
      ref={ref}
      type="button"
      disabled={!interactive}
      onClick={handleClick}
      aria-label="Annie pixel companion"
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
        {/* Pointed pixel ears (non-robotic silhouette) */}
        <rect x="3" y="1" width="1" height="1" fill={outline} />
        <rect x="12" y="1" width="1" height="1" fill={outline} />
        <rect x="3" y="2" width="2" height="1" fill={outline} />
        <rect x="11" y="2" width="2" height="1" fill={outline} />
        <rect x="3" y="3" width="3" height="1" fill={outline} />
        <rect x="10" y="3" width="3" height="1" fill={outline} />

        {/* Crown & organic stepped cheeks */}
        <rect x="6" y="4" width="4" height="1" fill={outline} />
        <rect x="2" y="4" width="1" height="6" fill={outline} />
        <rect x="13" y="4" width="1" height="6" fill={outline} />
        <rect x="3" y="10" width="1" height="2" fill={outline} />
        <rect x="12" y="10" width="1" height="2" fill={outline} />
        <rect x="4" y="12" width="8" height="1" fill={outline} />

        {/* Subtle inner ear & charcoal face fill */}
        <rect x="4" y="3" width="1" height="1" fill="#A8B0B8" opacity="0.6" />
        <rect x="11" y="3" width="1" height="1" fill="#A8B0B8" opacity="0.6" />
        <rect x="3" y="4" width="10" height="8" fill="#14161A" />
        <rect x="6" y="5" width="4" height="1" fill="#1A1C20" />

        {/* Expressive pixel eyes or thinking pulse */}
        {state === "thinking" ? (
          <>
            <rect x={4 + tick * 2} y="8" width="2" height="1" fill="#F4F6F8" />
            <rect x={4 + ((tick + 1) % 4) * 2} y="8" width="1" height="1" fill="#A8B0B8" opacity="0.55" />
          </>
        ) : (
          <>
            {/* Left eye */}
            {blink ? (
              <rect x={eyeXLeft} y="8" width="2" height="1" fill="#D6DCE2" />
            ) : (
              <>
                <rect x={eyeXLeft} y={eyeY} width="2" height="2" fill="#D6DCE2" />
                <rect x={eyeXLeft} y={eyeY} width="1" height="1" fill="#F4F6F8" />
              </>
            )}

            {/* Right eye (winks on click) */}
            {blink || wink ? (
              <rect x={eyeXRight} y="8" width="2" height="1" fill="#F4F6F8" />
            ) : (
              <>
                <rect x={eyeXRight} y={eyeY} width="2" height="2" fill="#D6DCE2" />
                <rect x={eyeXRight} y={eyeY} width="1" height="1" fill="#F4F6F8" />
              </>
            )}

            {/* Tiny pixel nose & collar glint */}
            <rect x="7" y="10" width="2" height="1" fill={wink ? "#F4F6F8" : "#A8B0B8"} />
          </>
        )}

        {/* Ground shadow */}
        <rect x="5" y="14" width="6" height="1" fill="#A8B0B8" opacity="0.3" />
      </svg>
    </button>
  );
}
