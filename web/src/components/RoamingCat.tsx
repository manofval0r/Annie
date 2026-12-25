import { useEffect, useRef } from "react";
import type { Walker } from "./roam/roam";

/**
 * The small Annie who lives on the page: climbs the cards, sits on badges and buttons, comes to the message
 * box to think, and can be picked up. The mockup's own engine; it finds places to stand by `data-ledge`,
 * card tops and Settings blocks. She steps aside only for the big Annie of an empty
 * chat (`data-other-cat`), and carries on from where that one sat. Nothing else hides her: scripts/watch-cat.mjs checks.
 */
export function RoamingCat({ tab, busy, writing, mood }: { tab: string; busy: boolean; writing: boolean; mood: "rest" | "nap" | "purr" | "zoomies" }) {
  const layer = useRef<HTMLCanvasElement>(null);
  const hit = useRef<HTMLDivElement>(null);
  const walker = useRef<Walker | null>(null);
  const now = useRef(tab);
  now.current = tab;

  useEffect(() => {
    const home = layer.current?.parentElement;
    // Not on a machine that would struggle to draw her, and not where motion is switched off.
    const small = ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 2;
    if (!home || small || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const over = new AbortController();
    let watch: MutationObserver | undefined;
    let gone = false;
    const start = async () => {
      const { roam } = await import("./roam/roam");
      if (gone || !layer.current || !hit.current) return;
      walker.current = roam(home, {
        layer: layer.current,
        hit: hit.current,
        getTab: () => now.current,
        typing: () => {
          const box = document.activeElement;
          if (!(box instanceof HTMLInputElement) || !box.value || !box.closest("[data-cat-dock]")) return null;
          const r = box.getBoundingClientRect(), p = home.getBoundingClientRect();
          return { x: r.left - p.left + Math.min(r.width - 10, box.value.length * 8), y: r.top - p.top };
        },
        // Clear of the menu and settings pill.
        ceiling: () => 60,
      });
      // Told of a change before it is painted, so one Annie takes over from the other without a gap.
      let feet: { x: number; y: number } | undefined;
      const look = () => {
        const big = home.querySelector("[data-other-cat]")?.getBoundingClientRect(), p = home.getBoundingClientRect();
        const seen = !!big && big.width > 0 && big.bottom > p.top && big.top < p.bottom;
        if (seen) feet = { x: big.left + big.width / 2 - p.left, y: big.bottom - p.top };
        walker.current?.show(!seen, feet);
      };
      watch = new MutationObserver(look);
      watch.observe(home, { childList: true, subtree: true });
      home.addEventListener("scroll", look, { capture: true, passive: true, signal: over.signal });
      look();
    };
    // The page first, then the cat.
    const idle = window.setTimeout(() => void start().catch(() => {}), 1500);
    return () => { gone = true; window.clearTimeout(idle); watch?.disconnect(); over.abort(); walker.current?.stop(); walker.current = null; };
  }, []);

  useEffect(() => { walker.current?.work(busy ? (writing ? "type" : "think") : null); }, [busy, writing]);
  useEffect(() => {
    const s = walker.current?.cat.debug;
    if (!s) return;
    if (mood === "nap") s.pose = "sleep";
    else if (mood === "purr") s.purr = 2.4;
    else if (mood === "zoomies") s.zoom = { s: s.surf, legs: 3 };
    else if (s.pose === "sleep") s.pose = null;
  }, [mood]);

  return (
    <>
      <canvas ref={layer} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-[25]" />
      <div ref={hit} title="Annie" className="absolute left-0 top-0 z-[26] hidden cursor-grab touch-none active:cursor-grabbing" />
    </>
  );
}
