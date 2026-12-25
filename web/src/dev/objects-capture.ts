// Dev only (/objects.html): draws one of the card objects at any moment, for the phone app's loops.
// scripts/render-objects.mjs asks for frames through window.frame(kind, t).
import "@fontsource-variable/nunito";
import { hub, type Stage } from "../living/stage";
import { Bell, Calendar, Coin, Envelope } from "../components/objects/icons";
import { List } from "../components/objects/list";
import { Clock, Hourglass, Page } from "../components/objects/icons2";

const MAKE: Record<string, (e: HTMLElement, c: HTMLCanvasElement) => Stage> = {
  bell: Bell, list: List, mail: Envelope, calendar: (e, c) => Calendar(e, c, [["", 0]].map(() => ["", ""] as unknown as [string, number]), ""), coin: (e, c) => Coin(e, c, "paw", "paw"), naira: (e, c) => Coin(e, c, "$", "₦"), page: Page, clock: (e, c) => Clock(e, c, 8), sand: (e, c) => Hourglass(e, c, 0.4),
};
const made: Record<string, { stage: Stage; canvas: HTMLCanvasElement }> = {};
declare global { interface Window { frame: (kind: string, t: number) => string; ready: boolean } }

window.frame = (kind, t) => {
  if (!made[kind]) {
    // The box is 140 css px; drawn at twice that, the canvas (143% of the box) comes out 400 px.
    const box = document.createElement("div");
    box.style.cssText = "position:absolute;left:60px;top:60px;width:140px;height:140px";
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;left:-21.52%;top:-21.52%;width:143.04%;height:143.04%";
    box.append(canvas);
    document.body.append(box);
    made[kind] = { stage: MAKE[kind](box, canvas), canvas };
  }
  const { stage, canvas } = made[kind];
  hub.frozen = t;
  (stage as unknown as { frame: (now: number) => void }).frame(0);
  return canvas.toDataURL("image/png");
};
document.fonts.load('900 20px "Nunito Variable"').then(() => { window.ready = true; });
