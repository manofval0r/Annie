import { useCallback, useEffect, useState, type FormEvent } from "react";

interface Listed { id: string; name: string; can: string; serverId?: string }
interface Found { name: string; about: string; host: string; url: string }

const pill = "inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full px-4 text-[13px] font-extrabold disabled:opacity-50";
const strong = `${pill} bg-[var(--a-ink)] text-[var(--a-bg)]`;
const quiet = `${pill} bg-[var(--a-card)] text-[var(--a-ink)]`;

/** Services people connect by signing in on the service's own page, then any other one by name or address. */
export function ServiceDirectory({ onChanged, onNotice }: { onChanged: () => void; onNotice: (text: string, kind: "info" | "error") => void }) {
  const [listed, setListed] = useState<Listed[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/services");
      if (!res.ok) throw new Error();
      setListed(((await res.json()) as { services: Listed[] }).services);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const disconnect = async (s: Listed) => {
    if (!s.serverId || !confirm(`Disconnect ${s.name}?`)) return;
    setBusy(s.id);
    const res = await fetch(`/api/mcp-clients/${s.serverId}`, { method: "DELETE" }).catch(() => null);
    setBusy("");
    if (!res?.ok) return onNotice(`${s.name} is still connected. Try again.`, "error");
    onNotice(`${s.name} is disconnected`, "info");
    await load();
    onChanged();
  };

  const add = async (url: string, name = "") => {
    setBusy(url);
    try {
      const res = await fetch("/api/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, name }) });
      const d = (await res.json()) as { go?: string; connected?: string; problem?: string; error?: string };
      if (d.go) return void (window.location.href = d.go);
      if (!d.connected) throw new Error(d.error ?? (d.problem === "needs_key" ? "That service does not let new apps sign in by themselves" : "That address did not answer as a service Annie can use"));
      onNotice(`${d.connected} is connected`, "info");
      onChanged();
    } catch (e) {
      onNotice(e instanceof Error ? e.message : "It did not connect", "error");
    } finally {
      setBusy("");
    }
  };

  const search = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (/^https:\/\//i.test(q)) return add(q);
    if (q.length < 2) return;
    setBusy("search");
    try {
      const res = await fetch(`/api/services/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error();
      setFound(((await res.json()) as { found: Found[] }).found);
    } catch {
      onNotice("The search did not work. Try again in a minute", "error");
    } finally {
      setBusy("");
    }
  };

  const row = "flex items-center justify-between gap-3 border-t border-[var(--a-mute)]/15 py-3 first:border-t-0";
  return (
    <section aria-labelledby="more-services" className="mt-8">
      <h2 id="more-services" className="text-[17px] font-extrabold text-[var(--a-ink)]">Sign in to more services</h2>
      <p className="mt-1 text-[13px] text-[var(--a-mute)]">You sign in on their page. Annie asks before she changes anything.</p>
      {failed ? (
        <button type="button" onClick={() => void load()} className={`${quiet} mt-3`}>This did not load. Try again</button>
      ) : (
        <ul className="mt-3 grid gap-x-8 md:grid-cols-2">
          {listed.map((s) => (
            <li key={s.id} className={row}>
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-[var(--a-ink)]">{s.name}</div>
                <div className="text-[12.5px] text-[var(--a-mute)]">{s.serverId ? "Connected" : s.can}</div>
              </div>
              {s.serverId ? (
                <button type="button" disabled={busy === s.id} onClick={() => void disconnect(s)} aria-label={`Disconnect ${s.name}`} className={quiet}>Disconnect</button>
              ) : (
                <a href={`/auth/connect?service=${s.id}`} aria-label={`Connect ${s.name}`} className={strong}>Connect</a>
              )}
            </li>
          ))}
        </ul>
      )}
      <h3 className="mt-6 text-[15px] font-extrabold text-[var(--a-ink)]">Add your own</h3>
      <form onSubmit={(e) => void search(e)} className="mt-2 flex gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Service name or address" placeholder="A name, or its https:// address" className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--a-mute)]/25 bg-[var(--a-bg)] px-3.5 text-[14px] text-[var(--a-ink)] placeholder-[var(--a-mute)] outline-none focus:border-[var(--a-ink)]/60" />
        <button type="submit" disabled={Boolean(busy) || query.trim().length < 2} className={strong}>{busy === "search" ? "Looking" : /^https:/i.test(query.trim()) ? "Add" : "Find"}</button>
      </form>
      {found && (
        <div className="mt-3" role="status">
          <p className="text-[12.5px] text-[var(--a-mute)]">{found.length ? "We have not checked these. Look at the address before you sign in." : "Nothing by that name that you can sign in to. If you have its address, paste it above."}</p>
          <ul className="mt-1">
            {found.map((f) => (
              <li key={f.url} className={row}>
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-bold text-[var(--a-ink)]">{f.name} <span className="font-semibold text-[var(--a-mute)]">{f.host}</span></div>
                  <div className="text-[12.5px] text-[var(--a-mute)]">{f.about}</div>
                </div>
                <button type="button" disabled={Boolean(busy)} onClick={() => void add(f.url, f.name)} aria-label={`Add ${f.name} from ${f.host}`} className={quiet}>{busy === f.url ? "Opening" : "Add"}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
