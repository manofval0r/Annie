import { useState } from "react";
import { CardTop } from "./CardTop";

/** A list to tick off. Each tick is her paw print, and tells Annie in an ordinary message. */
export function TodoCard({ list, items, where, busy, onSend }: { list: string; items: string[]; where?: string; busy?: boolean; onSend: (text: string) => void }) {
  const [done, setDone] = useState<number[]>([]);
  const left = items.length - done.length;
  return (
    <div className="relative mt-12 w-full rounded-[18px] bg-[#1b1d22] pb-2 text-[#f4f6f8]">
      <CardTop scene="list" title={`${list.charAt(0).toUpperCase()}${list.slice(1)} list`} meta={where} badge={left ? undefined : ["ok", "All done"]} figure={left ? `${left}` : undefined} note={left ? "left to do" : undefined} />
      <ul className="px-2 pt-1">
        {items.map((item, i) => {
          const ticked = done.includes(i);
          return (
            <li key={i}>
              <button
                type="button"
                disabled={busy || ticked}
                aria-pressed={ticked}
                onClick={() => {
                  setDone((d) => [...d, i]);
                  // The quotes keep "mac and cheese" one thing.
                  onSend(`Tick off "${item.replace(/"/g, "")}" from my ${list} list`);
                }}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-[12px] px-3 py-1.5 text-left text-[16px] font-bold enabled:hover:bg-white/5"
              >
                <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-colors ${ticked ? "border-[#2FB58A] bg-[#2FB58A]" : "border-white/35"}`}>
                  <svg viewBox="0 0 14 13" shapeRendering="crispEdges" className={`w-4 transition-transform duration-200 ease-[cubic-bezier(.3,1.6,.5,1)] motion-reduce:transition-none ${ticked ? "" : "scale-0"}`}><path fill="#14161B" d="M4 7h6v1H4zM3 8h8v3H3zM4 11h6v1H4zM1 4h2v3H1zM4 1h2v4H4zM8 1h2v4H8zM11 4h2v3h-2z" /></svg>
                </span>
                <span className={`min-w-0 [overflow-wrap:anywhere] ${ticked ? "line-through opacity-50" : ""}`}>{item}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
