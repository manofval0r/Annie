/**
 * Annie's state badge: a small cat face whose eyes act out the state. Always put words next to it,
 * the eyes decorate and the words inform. Same badge as the app and the mockup (`badge.js`).
 */
export type BadgeState = "watch" | "wait" | "ok" | "off" | "busy";

const COLOUR: Record<BadgeState, string> = {
  watch: "#F4F6F8",
  wait: "#FDD663",
  ok: "#6EE7B7",
  off: "#A8B0B8",
  busy: "#8FB8FF",
};

function Eye({ state, x }: { state: BadgeState; x: number }) {
  if (state === "ok") return <path d={`M${x} 8v-4h2v-2h2v-2h2v2h2v2h2v4h-2v-2h-2v-2h-2v2h-2v2z`} fill="currentColor" />;
  if (state === "off") return <path d={`M${x} 5h10v2h-10z`} fill="currentColor" />;
  return (
    <>
      <path d={`M${x} 1h10v8h-10z`} fill="currentColor" />
      <path d={`M${x + 3} 3h4v6h-4z`} fill="#0D0E11" className={state === "busy" ? "annie-read" : "annie-look"} />
    </>
  );
}

export function CatEyes({ state }: { state: BadgeState }) {
  return (
    <svg viewBox="0 0 28 10" aria-hidden="true" className="h-[10px] w-7 shrink-0" style={{ color: COLOUR[state] }} shapeRendering="crispEdges">
      <Eye state={state} x={0} />
      <Eye state={state} x={16} />
    </svg>
  );
}

export function CatBadge({ state, children }: { state: BadgeState; children: React.ReactNode }) {
  return (
    <span data-ledge className="relative mt-[9px] inline-flex items-center gap-[9px] whitespace-nowrap rounded-[4px] bg-[var(--a-line)] px-[11px] py-2 pl-[9px] text-[13px] font-extrabold leading-none text-[var(--a-ink)]">
      <svg viewBox="0 0 36 8" aria-hidden="true" className="absolute left-[5px] top-[-7px] h-2 w-9 fill-[var(--a-line)]" shapeRendering="crispEdges">
        <path d="M0 8V2h2V0h2v2h2v2h2v2h2v2zM26 8V6h2V4h2V2h2V0h2v2h2v6z" />
      </svg>
      <CatEyes state={state} />
      {children}
    </span>
  );
}
