import { useEffect, useRef } from "react";
import { Weather } from "../living/weather.js";
import { run } from "../living/stage.js";

/**
 * The weather card as a small living place: the sky, the sun or moon, clouds, wind in the grass, and Annie.
 * It is the same scene as the design mockup. With a mouse it plays back: by day the butterfly is your
 * cursor; at night the fireflies come to it, one behind another, and Annie watches; the grass parts.
 * Loaded only when a weather card appears, so the rest of the page does not carry it.
 */
export interface LivingWeatherProps {
  place: string;
  tempC: number;
  summary?: string;
  rainProbability?: number;
  uvIndex?: number;
  airNote?: string;
}

let started = false;

/** Which sky to draw, from what the server said and the hour on the person's clock. */
export function skyFor(p: LivingWeatherProps, hour = new Date().getHours()): string {
  const s = (p.summary ?? "").toLowerCase();
  // "No rain tonight" is not rain. When the server gives a chance, that decides; the words only help without it.
  const rainy = p.rainProbability !== undefined ? p.rainProbability >= 60 : /\b(rain|shower|storm|drizzle)/.test(s.replace(/\bno (rain|showers?)\b/g, ""));
  if (/snow|sleet|flurr/.test(s)) return "snow";
  if (rainy) return "rain";
  if (/wind|gust|breez/.test(s) && !/\bno wind\b/.test(s)) return "wind";
  if (/clear night|starry|moonlit/.test(s) || (/tonight|overnight/.test(s) && hour >= 17)) return "night";
  if (hour < 6 || hour >= 20) return "night";
  if (hour >= 17) return "sunset";
  return "day";
}

const skyline = (place: string) => (/toronto/i.test(place) ? "toronto" : /lagos|ikeja|yaba|lekki|victoria island/i.test(place) ? "lagos" : "none");

export default function LivingWeather(p: LivingWeatherProps) {
  const el = useRef<HTMLDivElement | null>(null);
  const scene = useRef<Weather | null>(null);
  const sky = skyFor(p);

  useEffect(() => {
    if (!el.current) return;
    if (!started) {
      started = true;
      run();
    }
    const w = new Weather(el.current, { cond: sky, pop: 40, catX: 0.42, place: skyline(p.place) });
    w.setPlace(skyline(p.place));
    w.wantCat = true;
    scene.current = w;
    return () => {
      w.stage.dispose();
      scene.current = null;
    };
    // The scene is made once. A new sky is a crossfade, below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    scene.current?.set(sky);
  }, [sky]);

  const chips = [
    p.rainProbability !== undefined ? `${Math.round(p.rainProbability)}% chance of rain` : null,
    p.uvIndex !== undefined ? `UV ${Math.round(p.uvIndex)}` : null,
    p.airNote ?? null,
  ].filter(Boolean) as string[];

  return (
    <div
      ref={el}
      data-other-cat
      className="living relative mt-12 h-[400px] rounded-[var(--a-r-card,18px)] bg-[#13224a] text-white sm:h-[440px]"
      role="group"
      aria-label={`Weather in ${p.place}: ${Math.round(p.tempC)} degrees. ${p.summary ?? ""}`}
    >
      <canvas className="sky" aria-hidden="true" />
      <canvas className="world" aria-hidden="true" />
      <div className="pointer-events-none absolute left-5 top-4 max-w-[64%]" style={{ textShadow: "0 1px 14px rgba(0,0,0,.4), 0 0 2px rgba(0,0,0,.3)" }}>
        <div className="text-[17px] font-extrabold">{p.place}</div>
        <div className="-ml-1 text-[88px] font-extrabold leading-[0.95] tracking-[-0.05em]">{Math.round(p.tempC)}°</div>
        {p.summary && <div className="mt-1 max-w-[12em] text-[15px] font-bold leading-snug">{p.summary}</div>}
      </div>
      {chips.length > 0 && (
        <div className="absolute inset-x-2 bottom-2 flex flex-wrap justify-center gap-x-4 gap-y-1 rounded-[var(--a-r-inner,10px)] bg-[#0b1020]/70 px-3 py-2.5 text-[12.5px] font-bold backdrop-blur-md">
          {chips.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
      )}
    </div>
  );
}
