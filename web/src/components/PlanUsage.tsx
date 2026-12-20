import { useCallback, useEffect, useRef, useState } from "react";

type Window = { used: number; limit: number; resetsAt: string };
type Usage = { plan: "base" | "pro" | "max"; owner: boolean; day: Window; week: Window };
type Entry = { email: string; plan: string; createdAt: string };

const NAMES = { base: "Base", pro: "Pro", max: "Max" };
const pill = "inline-flex min-h-[var(--a-hit)] items-center justify-center rounded-full border border-[var(--a-edge)] px-4 text-[14px] font-extrabold hover:bg-[var(--a-ink)]/8 disabled:opacity-50";

const short = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`);

function Dial({ label, w, size = 64 }: { label: string; w: Window; size?: number }) {
  const part = Math.min(1, w.used / w.limit);
  const round = 2 * Math.PI * 26;
  return (
    <div className="flex items-center gap-3" role="img" aria-label={`${label}: ${w.used} of ${w.limit} tokens used`}>
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="26" fill="none" strokeWidth="8" stroke="var(--a-line)" />
        <circle cx="32" cy="32" r="26" fill="none" strokeWidth="8" strokeLinecap="round" stroke={part >= 1 ? "#d64545" : "var(--a-ink)"} strokeDasharray={`${part * round} ${round}`} transform="rotate(-90 32 32)" />
        <text x="32" y="37" textAnchor="middle" fontSize="15" fontWeight="900" fill="var(--a-ink)">{Math.round(part * 100)}%</text>
      </svg>
      <div>
        <div className="text-[15px] font-extrabold">{label}</div>
        <div className="text-[13px] font-semibold text-[var(--a-mute)]">{short(w.used)} of {short(w.limit)} tokens</div>
      </div>
    </div>
  );
}

/** How much of the plan is used, the way to ask for more, and for the owner who has asked. */
export function PlanUsage({ email, compact = false }: { email?: string | null; compact?: boolean }) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [open, setOpen] = useState<"upgrade" | "list" | null>(null);
  const [address, setAddress] = useState(email ?? "");
  const [note, setNote] = useState("");
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const load = useCallback(() => {
    fetch("/api/usage").then((r) => (r.ok ? r.json() : null)).then(setUsage).catch(() => {});
  }, []);
  useEffect(load, [load]);
  useEffect(() => { if (email) setAddress(email); }, [email]);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const join = async (plan: "pro" | "max") => {
    setNote("Adding you…");
    const res = await fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: address, plan }) }).catch(() => null);
    const body = res ? await res.json().catch(() => null) : null;
    setNote(res?.ok ? `You're on the ${NAMES[plan]} waitlist.` : body?.error ?? "Couldn't reach Annie. Try again.");
  };
  const showList = async () => {
    setOpen("list");
    setEntries(null);
    const res = await fetch("/api/admin/waitlist").catch(() => null);
    setEntries(res?.ok ? (await res.json()).entries : []);
  };

  if (!usage?.day) return null;
  // In the chat menu: today only, small. The rest lives in Settings.
  if (compact) return <div className="rounded-[var(--a-r-card)] bg-[var(--a-card)] px-4 py-2.5 text-[var(--a-ink)]"><Dial label="Today" w={usage.day} size={48} /></div>;
  return (
    <div className="rounded-[var(--a-r-card)] bg-[var(--a-card)] px-4 py-4 text-[var(--a-ink)]">
      <div className="flex items-center gap-3">
        <div className="flex-1 text-[19px] font-extrabold">{NAMES[usage.plan]} plan</div>
        {usage.owner && <button type="button" onClick={showList} className={pill}>Waitlist</button>}
        {usage.plan !== "max" && <button type="button" onClick={() => { setNote(""); setOpen("upgrade"); }} className={pill}>Upgrade</button>}
      </div>
      <div className="mt-3 flex flex-wrap gap-6">
        <Dial label="Today" w={usage.day} size={112} />
        <Dial label="This week" w={usage.week} size={112} />
      </div>
      <div className="mt-4 border-t border-[var(--a-line)] pt-3">
        <div className="text-[15.5px] font-extrabold">Rules Annie always keeps</div>
        <div className="text-[13.5px] font-semibold leading-snug text-[var(--a-mute)]">
          {usage.plan === "base" ? "Part of Pro and Max. Rules you already have still apply." : "In the chat, type /rule and then what she should always do."}
        </div>
      </div>

      <dialog ref={dialog} onClose={() => setOpen(null)} className="m-auto w-[min(92vw,440px)] rounded-[var(--a-r-card)] bg-[var(--a-card)] p-5 text-[var(--a-ink)] backdrop:bg-black/50">
        {open === "upgrade" && (
          <>
            <h2 className="text-[22px] font-black">Upgrades aren't open yet</h2>
            <p className="mt-1 text-[14px] font-semibold text-[var(--a-mute)]">Join the waitlist and we'll write when they are.</p>
            <input type="email" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="you@example.com" aria-label="Your email" className="mt-4 min-h-[50px] w-full rounded-full border border-[var(--a-edge)] bg-transparent px-4 text-[16px] font-semibold" />
            <div className="mt-3 flex gap-2">
              {(usage.plan === "pro" ? (["max"] as const) : (["pro", "max"] as const)).map((p) => (
                <button key={p} type="button" disabled={!address.trim()} onClick={() => join(p)} className={`${pill} flex-1`}>Join for {NAMES[p]}</button>
              ))}
            </div>
            <p role="status" className="mt-3 min-h-[20px] text-[14px] font-extrabold">{note}</p>
          </>
        )}
        {open === "list" && (
          <>
            <h2 className="text-[22px] font-black">Waitlist{entries ? ` (${entries.length})` : ""}</h2>
            {!entries ? <p className="mt-2 font-semibold">Loading…</p> : entries.length === 0 ? <p className="mt-2 font-semibold">Nobody yet.</p> : (
              <ul className="mt-3 max-h-[55vh] overflow-y-auto">
                {entries.map((e) => (
                  <li key={e.email} className="flex gap-3 border-t border-[var(--a-line)] py-2 text-[14px] font-semibold first:border-t-0">
                    <span className="min-w-0 flex-1 break-all">{e.email}</span>
                    <span className="text-[var(--a-mute)]">{e.plan} · {new Date(e.createdAt).toLocaleDateString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <button type="button" onClick={() => setOpen(null)} className={`${pill} mt-4 w-full`}>Close</button>
      </dialog>
    </div>
  );
}
