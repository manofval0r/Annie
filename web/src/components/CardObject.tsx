import { useEffect, useRef } from "react";
import { run, type Stage } from "../living/stage";

/** The mockup's 3D objects, one per kind of card. Loaded only when a card shows one. */
export type ObjectKind = "bell" | "mail" | "calendar" | "coin" | "page" | "clock" | "sand" | "plane" | "bubble" | "list";

const make: Record<ObjectKind, (el: HTMLElement, c: HTMLCanvasElement, extra?: unknown) => Promise<Stage>> = {
  bell: async (e, c) => (await import("./objects/icons")).Bell(e, c),
  mail: async (e, c) => (await import("./objects/icons")).Envelope(e, c),
  calendar: async (e, c, x) => {
    const d = (x as Date | undefined) ?? new Date();
    const days = [-3, -2, -1, 0].map((n) => { const t = new Date(d); t.setDate(d.getDate() + n); return [t.toLocaleDateString("en", { weekday: "short" }).toUpperCase(), t.getDate()] as [string, number]; });
    return (await import("./objects/icons")).Calendar(e, c, days, d.toLocaleDateString("en", { month: "long" }).toUpperCase());
  },
  coin: async (e, c, x) => { const [a, b] = (x as [string, string] | undefined) ?? ["paw", "paw"]; return (await import("./objects/icons")).Coin(e, c, a, b); },
  page: async (e, c) => (await import("./objects/icons2")).Page(e, c),
  clock: async (e, c, x) => (await import("./objects/icons2")).Clock(e, c, (x as number | undefined) ?? 8),
  sand: async (e, c, x) => (await import("./objects/icons2")).Hourglass(e, c, (x as number | undefined) ?? 0.4),
  list: async (e, c) => (await import("./objects/list")).List(e, c),
  plane: async (e, c) => (await import("./objects/icons2")).Plane(e, c),
  bubble: async (e, c) => (await import("./objects/icons2")).Bubble(e, c),
};

/**
 * Sits on the card's top-right corner and pokes out above it, as in the mockup: 158 px, 46 px above the
 * card. Its card needs room above it (pt) and must not clip it. No background, no touch.
 */
export function CardObject({ kind, extra, size = 158 }: { kind: ObjectKind; extra?: unknown; size?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let stage: Stage | null = null;
    let gone = false;
    if (box.current && canvas.current) {
      const [el, cv] = [box.current, canvas.current];
      // The objects print words on themselves, so the font has to be there first.
      void document.fonts.load('900 20px "Nunito Variable"').catch(() => []).then(() => make[kind](el, cv, extra)).then((s) => { if (gone) s.dispose(); else { stage = s; run(); } }).catch(() => {});
    }
    return () => { gone = true; stage?.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);
  return (
    <div ref={box} aria-hidden="true" className="pointer-events-none absolute right-[2px] z-[2]" style={{ width: size, height: size, top: -size * 0.29 }}>
      <canvas ref={canvas} className="absolute" style={{ left: "-21.52%", top: "-21.52%", width: "143.04%", height: "143.04%" }} />
    </div>
  );
}
