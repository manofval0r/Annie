export interface Walker {
  cat: { debug: Record<string, unknown> & { surf: string; mode: string }; resize(): void };
  stop(): void;
  work(kind: "think" | "type" | null): void;
  show(on: boolean, from?: { x: number; y: number }): void;
}
export function roam(phone: HTMLElement, o: { layer: HTMLCanvasElement; hit: HTMLElement; getTab: () => string; typing: () => { x: number; y: number } | null; ceiling?: () => number }): Walker;
