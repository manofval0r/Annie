import { useCallback, useEffect, useState } from "react";
import { act, actMain, Group } from "./Jobs";

interface Money {
  totalBase: number;
  byCategory: Array<{ category: string; totalBase: number }>;
  recent: Array<{ id: string; vendor: string; amount: number; currency: string; baseCurrency?: string; category: string; occurredAt: string }>;
  budgets: Array<{ category: string; monthlyLimit: number; currency: string }>;
}
interface Renewal { id: string; vendor: string; amount: number; currency: string; cadence: string; nextRenewalAt?: string | null }

const HUES = ["#5E9CF0", "#F2A93B", "#52B788", "#E5685F", "#A78BFA"];
const fmt = (n: number, c: string) => {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: c, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); }
  catch { return `${n.toLocaleString()} ${c}`; }
};
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

function Line({ when, name, what, cost }: { when: string; name: string; what: string; cost: string }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <span className="w-[76px] shrink-0 text-[12px] font-bold text-[var(--a-mute)]">{when}</span>
      <span className="min-w-0 flex-1">
        <b className="block truncate text-[14px] text-[var(--a-ink)]">{name}</b>
        <span className="block text-[12px] text-[var(--a-mute)]">{what}</span>
      </span>
      <strong className="text-[14px] text-[var(--a-ink)]">{cost}</strong>
    </div>
  );
}

/** What was spent this month and what renews. Adding goes through the chat, as you would say it. */
export function MoneyPanel({ subscriptions, onAskInChat }: { subscriptions: Renewal[]; onAskInChat: (text: string) => void }) {
  const [money, setMoney] = useState<Money | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "failed" | "checking">("loading");
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/expenses");
      if (!res.ok) throw new Error();
      setMoney((await res.json()) as Money);
      setState("ok");
    } catch { setState("failed"); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const findReceipts = async () => {
    setState("checking");
    await fetch("/api/expenses/sync-gmail", { method: "POST" }).catch(() => {});
    await load();
  };

  if (state === "loading") return <p className="text-center text-[14px] text-[var(--a-mute)]">Adding it up…</p>;
  if (!money) return <p className="text-center text-[14px] text-[var(--a-mute)]">Spending didn't load. Try again in a moment.</p>;

  const cur = money.recent?.[0]?.baseCurrency || "USD";
  const cats = money.byCategory ?? [];
  const budget = (money.budgets ?? []).filter((b) => b.currency === cur).reduce((s, b) => s + b.monthlyLimit, 0);
  const left = budget - money.totalBase;
  return (
    <div className="space-y-4">
      <article className="rounded-[18px] bg-[var(--a-card)] p-4">
        <h3 className="text-[13px] font-extrabold text-[var(--a-mute)]">{new Date().toLocaleDateString(undefined, { month: "long" })} so far</h3>
        <p className="mt-1 text-[34px] font-black leading-none text-[var(--a-ink)]">{fmt(money.totalBase ?? 0, cur)}</p>
        {budget > 0 && <p className="mt-1 text-[13px] text-[var(--a-mute)]">{left >= 0 ? `${fmt(left, cur)} left of ${fmt(budget, cur)}` : `${fmt(-left, cur)} over ${fmt(budget, cur)}`}</p>}
        {cats.length > 0 && (
          <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-[var(--a-bg)]" role="img" aria-label={cats.map((c) => `${c.category} ${fmt(c.totalBase, cur)}`).join(", ")}>
            {cats.map((c, i) => <i key={c.category} style={{ flex: `${c.totalBase} 0 0`, background: HUES[i % HUES.length] }} />)}
            {left > 0 && <i style={{ flex: `${left} 0 0` }} />}
          </div>
        )}
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {cats.map((c, i) => (
            <li key={c.category} className="flex items-center gap-1.5 text-[12px] font-bold text-[var(--a-ink)]">
              <i className="size-2 rounded-full" style={{ background: HUES[i % HUES.length] }} />{c.category} {fmt(c.totalBase, cur)}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2">
          <button type="button" className={actMain} onClick={() => onAskInChat("I spent ")}>Add spending</button>
          <button type="button" className={act} onClick={() => onAskInChat("Set my monthly budget to ")}>Change budget</button>
        </div>
      </article>
      <p className="px-1 text-[12px] text-[var(--a-mute)]">This is what you tell Annie you spent, plus receipts she finds in Gmail. She never sees your bank.</p>
      {subscriptions.length > 0 && (
        <Group name="Renewing soon">
          <div className="rounded-[18px] bg-[var(--a-card)] py-1">
            {subscriptions.map((s) => <Line key={s.id} when={s.nextRenewalAt ? day(s.nextRenewalAt) : "No date"} name={s.vendor} what={s.cadence} cost={fmt(s.amount, s.currency)} />)}
          </div>
        </Group>
      )}
      {(money.recent?.length ?? 0) > 0 && (
        <Group name="Recent">
          <div className="rounded-[18px] bg-[var(--a-card)] py-1">
            {money.recent.map((e) => <Line key={e.id} when={day(e.occurredAt)} name={e.vendor} what={e.category} cost={fmt(e.amount, e.currency)} />)}
          </div>
        </Group>
      )}
      <button type="button" disabled={state === "checking"} className={`${act} w-full`} onClick={() => void findReceipts()}>
        {state === "checking" ? "Looking…" : "Find receipts in Gmail"}
      </button>
    </div>
  );
}
