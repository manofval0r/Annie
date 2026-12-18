export const still: boolean;
export const hub: { quality: number; stages: Stage[]; dead: boolean; frozen: number | null; paused: boolean };
export class Stage {
  dispose(): void;
  replay(): void;
  seen: number;
}
export function run(before?: (t: number) => void): void;
