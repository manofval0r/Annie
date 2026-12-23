import type { Stage } from "../../living/stage";
type Make = (el: HTMLElement, canvas: HTMLCanvasElement) => Stage;
export const Page: Make;
export function Clock(el: HTMLElement, canvas: HTMLCanvasElement, hour?: number): Stage;
export function Hourglass(el: HTMLElement, canvas: HTMLCanvasElement, left?: number): Stage;
export const Plane: Make;
export function Bubble(el: HTMLElement, canvas: HTMLCanvasElement, color?: string): Stage;
