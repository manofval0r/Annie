import { useEffect, useRef, useState } from "react";

interface AnnieMascotProps {
  size?: number;
  className?: string;
  state?: "idle" | "thinking" | "alert";
  interactive?: boolean;
}

/**
 * Minimalist 2D pixelated glyph companion for Annie (11x11 crispEdges grid).
 * Tracks pointer subtly with pixel eyes, blinks naturally, and responds to clicks.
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
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 260));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 260));
      setGaze({ x: Math.round(dx * 2) * 0.25, y: Math.round(dy * 2) * 0.25 });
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
      blinkTimeout = window.setTimeout(() => setBlink(false), 140);
    }, 4200);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || state !== "thinking") return;
    const id = window.setInterval(() => setTick((t) => (t + 1) % 5), 180);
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

  const frameColor = state === "alert" ? "#F4F6F8" : "#D6DCE2";

  return (
    <button
      ref={ref}
      type="button"
      disabled={!interactive}
      onClick={handleClick}
      aria-label="Annie pixel glyph"
      style={{ width: size, height: size }}
      className={`group relative grid shrink-0 place-items-center rounded-xl transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F6F8] ${
        interactive ? "cursor-pointer active:scale-90" : "cursor-default"
      } ${className}`}
    >
      <svg
        viewBox="0 0 11 11"
        width={size}
        height={size}
        shapeRendering="crispEdges"
        className="overflow-visible"
        aria-hidden="true"
      >
        {/* Outer pixel antenna & frame */}
        <rect x="5" y="0" width="1" height="1" fill="#A8B0B8" />
        <rect x="2" y="1" width="7" height="1" fill={frameColor} />
        <rect x="1" y="2" width="1" height="6" fill={frameColor} />
        <rect x="9" y="2" width="1" height="6" fill={frameColor} />
        <rect x="2" y="8" width="7" height="1" fill={frameColor} />
        {/* Pixel base shadow / stand */}
        <rect x="3" y="10" width="5" height="1" fill="#A8B0B8" opacity="0.45" />

        {/* Obsidian face screen */}
        <rect x="2" y="2" width="7" height="6" fill="#0D0E11" />

        {/* Interactive eyes */}
        {state === "thinking" ? (
          <>
            <rect x={3 + tick} y="4" width="1" height="1" fill="#F4F6F8" />
            <rect x={3 + ((tick + 1) % 5)} y="4" width="1" height="1" fill="#A8B0B8" />
            <rect x={3 + ((tick + 2) % 5)} y="4" width="1" height="1" fill="#A8B0B8" opacity="0.4" />
          </>
        ) : (
          <>
            {/* Left eye */}
            <rect
              x={3 + gaze.x}
              y={blink ? 5 : 4 + gaze.y}
              width="1"
              height={blink ? 1 : 2}
              fill="#F4F6F8"
            />
            {/* Right eye (winks on click) */}
            <rect
              x={7 + gaze.x}
              y={blink || wink ? 5 : 4 + gaze.y}
              width="1"
              height={blink || wink ? 1 : 2}
              fill="#F4F6F8"
            />
            {/* Subtle pixel smile / neutral glyph */}
            <rect x="4" y="7" width="3" height="1" fill={wink ? "#F4F6F8" : "#A8B0B8"} opacity={wink ? 1 : 0.65} />
          </>
        )}
      </svg>
    </button>
  );
}
