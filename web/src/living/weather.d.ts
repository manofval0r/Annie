import type { Stage } from "./stage.js";
export class Weather {
  constructor(card: HTMLElement, opts?: { cond?: string; pop?: number; catX?: number; focus?: number; intro?: boolean; place?: string; routine?: string | null; full?: boolean });
  wantCat: boolean;
  stage: Stage;
  set(cond: string): void;
  setPlace(name: string): void;
}
