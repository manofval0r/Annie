import { useEffect, useState } from "react";
import { CatEyes } from "./CatBadge";

export type Step = { label: string; state: "done" | "doing" | "waiting" };

/** Reads the server's "progress" event. Anything it does not know is left out. */
export function readSteps(payload: Record<string, unknown>): Step[] {
  return (Array.isArray(payload.steps) ? payload.steps : [])
    .filter((s): s is Step => typeof s?.label === "string" && ["done", "doing", "waiting"].includes(s?.state))
    .slice(0, 12);
}

const EYES = { done: "ok", doing: "busy", waiting: "off" } as const;

/**
 * A long job, step by step, where the answer will be. Her eyes say how each one stands: smiling when it is
 * done, reading while she is on it, closed while it waits. The words say it too, for anyone not looking.
 */
export function ProgressSteps({ steps }: { steps: Step[] }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  // Every tool is back but the answer is not: she is writing it.
  const all: Step[] = steps.every((s) => s.state === "done") ? [...steps, { label: "Writing your answer", state: "doing" }] : steps;
  const doing = all.find((s) => s.state === "doing");
  return (
    <div data-ledge className="w-full max-w-[420px] rounded-[var(--a-r-card)] bg-[var(--a-card)] px-[18px] py-4 text-[var(--a-ink)]">
      <div className="flex items-baseline justify-between">
        <b className="text-[17px] font-extrabold tracking-[-0.2px]">Working on it</b>
        {/* A quick job needs no clock. */}
        {seconds >= 5 && <span className="text-[13px] font-bold tabular-nums text-[var(--a-mute)]">{seconds} s</span>}
      </div>
      <ol className="mt-3">
        {all.map((s, i) => (
          <li key={i} className="relative flex items-center gap-3 pb-3 last:pb-0">
            {i < all.length - 1 && <span aria-hidden="true" className={`absolute bottom-0 left-[18px] top-[26px] w-[2px] rounded-full ${s.state === "done" ? "bg-[#6EE7B7]/50" : "bg-[var(--a-line)]"}`} />}
            <span className="flex h-[26px] w-[38px] shrink-0 items-center justify-center rounded-[4px] bg-[var(--a-line)]"><CatEyes state={EYES[s.state]} /></span>
            <span className={`text-[15px] ${s.state === "doing" ? "font-extrabold" : "font-semibold text-[var(--a-mute)]"}`}>{s.label}</span>
            <span className="sr-only">, {s.state === "doing" ? "in progress" : s.state}</span>
          </li>
        ))}
      </ol>
      <span role="status" className="sr-only">{doing?.label}</span>
    </div>
  );
}
