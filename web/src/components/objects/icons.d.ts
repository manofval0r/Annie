import type { Stage } from "../../living/stage";
type Make = (el: HTMLElement, canvas: HTMLCanvasElement, ...rest: never[]) => Stage;
export const Bell: Make;
export const Envelope: Make;
export function Calendar(el: HTMLElement, canvas: HTMLCanvasElement, days?: [string, number][], month?: string): Stage;
export function Coin(el: HTMLElement, canvas: HTMLCanvasElement, from?: string, to?: string): Stage;
