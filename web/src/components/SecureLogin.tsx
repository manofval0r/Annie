import { useEffect, useRef, useState } from "react";

/** A box for a site's username and password. The password goes to the vault only: never into the chat, a log, or a message. */
export function LoginBox({ site, onSaved }: { site?: string; onSaved: (site: string) => void }) {
  const [name, setName] = useState(site ?? "");
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const field = "mt-1 min-h-[48px] w-full rounded-full border border-[var(--a-edge)] bg-transparent px-4 text-[16px] font-semibold";

  const save = async () => {
    setBusy(true);
    setSaid("");
    try {
      const res = await fetch("/api/logins", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ site: name.trim(), username: user.trim(), password: pass }) });
      if (!res.ok) throw new Error(res.status === 401 ? "Sign in to save a login." : "Couldn't save it. Try again.");
      setPass("");
      setUser("");
      onSaved(name.trim());
    } catch (e) {
      setSaid((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); void save(); }}
      autoComplete="off"
      className="grid gap-3 text-[var(--a-ink)]"
    >
      {!site && (
        <label className="text-[13.5px] font-extrabold">Site<input value={name} onChange={(e) => setName(e.target.value)} placeholder="example.com" autoCapitalize="none" className={field} /></label>
      )}
      <label className="text-[13.5px] font-extrabold">Username or email<input value={user} onChange={(e) => setUser(e.target.value)} autoComplete="off" autoCapitalize="none" className={field} /></label>
      <label className="text-[13.5px] font-extrabold">
        Password
        <span className="relative block">
          <input value={pass} onChange={(e) => setPass(e.target.value)} type={shown ? "text" : "password"} autoComplete="new-password" className={`${field} pr-20`} />
          <button type="button" onClick={() => setShown((s) => !s)} aria-pressed={shown} className="absolute right-2 top-1/2 min-h-[40px] -translate-y-1/2 rounded-full px-3 text-[13px] font-extrabold">{shown ? "Hide" : "Show"}</button>
        </span>
      </label>
      <p className="text-[13px] font-semibold text-[var(--a-mute)]">Goes straight to your vault. Annie never reads it.</p>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy || !name.trim() || !user.trim() || !pass} className="min-h-[48px] rounded-full bg-[var(--a-inv)] px-6 text-[14.5px] font-extrabold text-[var(--a-on)] disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
        <span role="status" className="text-[13.5px] font-extrabold">{said}</span>
      </div>
    </form>
  );
}

/** The chat card: save, then carry on with what was being done. */
export function SecureLoginCard({ site, then, busy, onSend }: { site: string; then: string; busy?: boolean; onSend: (text: string) => void }) {
  const [done, setDone] = useState(false);
  return (
    <div className="w-full rounded-[18px] bg-[#1b1d22] p-4 text-[#f4f6f8] [--a-ink:#f4f6f8] [--a-edge:#ffffff33] [--a-mute:#a8b0bd] [--a-inv:#f4f6f8] [--a-on:#14161b]">
      <div className="text-[17px] font-black">Log in to {site}</div>
      {done ? (
        <p className="mt-2 text-[14px] font-semibold">Saved. Carrying on…</p>
      ) : (
        <div className="mt-3">
          <LoginBox site={site} onSaved={(s) => { setDone(true); if (!busy) onSend(`Yes, use my saved login for ${s} and continue: ${then}`); }} />
        </div>
      )}
    </div>
  );
}

/** Settings: what is saved, never the passwords. */
export function SavedLogins() {
  const [list, setList] = useState<{ site: string; username: string; savedAt: string }[] | null>(null);
  const [adding, setAdding] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const load = () => fetch("/api/logins").then((r) => (r.ok ? r.json() : null)).then((b) => setList(b?.logins ?? null)).catch(() => {});
  useEffect(() => { void load(); }, []);
  useEffect(() => { if (adding) dialog.current?.showModal(); else dialog.current?.close(); }, [adding]);
  if (!list) return null;
  return (
    <section aria-labelledby="set-logins" className="mt-8">
      <h2 id="set-logins" className="px-2 pb-2.5 text-[19px] font-extrabold">Saved logins</h2>
      <div className="overflow-hidden rounded-[var(--a-r-card)] bg-[var(--a-card)]">
        {list.length === 0 && <p className="px-4 py-3 text-[14px] font-semibold text-[var(--a-mute)]">Nothing saved. Annie never sees what you save.</p>}
        {list.map((l) => (
          <div key={l.site} className="flex items-center gap-3 border-t border-[var(--a-line)] px-4 py-3 first:border-t-0">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15.5px] font-extrabold">{l.site}</div>
              <div className="truncate text-[13.5px] font-semibold text-[var(--a-mute)]">{l.username}</div>
            </div>
            <button type="button" onClick={() => void fetch(`/api/logins/${encodeURIComponent(l.site)}`, { method: "DELETE" }).then(load)} className="min-h-[var(--a-hit)] rounded-full border border-[var(--a-edge)] px-4 text-[14px] font-extrabold">Delete</button>
          </div>
        ))}
        <div className="border-t border-[var(--a-line)] px-4 py-3">
          <button type="button" onClick={() => setAdding(true)} className="min-h-[var(--a-hit)] rounded-full border border-[var(--a-edge)] px-4 text-[14px] font-extrabold">Add a login</button>
        </div>
      </div>
      <dialog ref={dialog} onClose={() => setAdding(false)} className="m-auto w-[min(92vw,440px)] rounded-[var(--a-r-card)] bg-[var(--a-card)] p-5 text-[var(--a-ink)] backdrop:bg-black/50">
        <h2 className="mb-3 text-[22px] font-black">Add a login</h2>
        {adding && <LoginBox onSaved={() => { setAdding(false); void load(); }} />}
        <button type="button" onClick={() => setAdding(false)} className="mt-3 min-h-[var(--a-hit)] w-full rounded-full border border-[var(--a-edge)] text-[14px] font-extrabold">Close</button>
      </dialog>
    </section>
  );
}

/** Opening /?login=<site> (Telegram and Discord link here) asks for that site's login. */
export function LoginLink() {
  const site = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("login");
  const [open, setOpen] = useState(Boolean(site));
  const [saved, setSaved] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) dialog.current?.showModal(); }, [open]);
  if (!site || !open) return null;
  const line = `Yes, use my saved login for ${site} and continue: `;
  return (
    <dialog ref={dialog} onClose={() => setOpen(false)} className="m-auto w-[min(92vw,440px)] rounded-[var(--a-r-card)] bg-[var(--a-card)] p-5 text-[var(--a-ink)] backdrop:bg-black/50">
      <h2 className="mb-3 text-[22px] font-black">Log in to {site.slice(0, 80)}</h2>
      {saved ? (
        <div className="grid gap-3">
          <p className="text-[14.5px] font-semibold">Saved. Tell Annie: <b>{line.trim()}</b> and what you wanted done.</p>
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(line); setCopied(true); }} className="min-h-[48px] rounded-full bg-[var(--a-inv)] px-5 text-[14.5px] font-extrabold text-[var(--a-on)]">{copied ? "Copied" : "Copy"}</button>
        </div>
      ) : (
        <LoginBox site={site.slice(0, 80)} onSaved={setSaved} />
      )}
      <button type="button" onClick={() => setOpen(false)} className="mt-3 min-h-[var(--a-hit)] w-full rounded-full border border-[var(--a-edge)] text-[14px] font-extrabold">Close</button>
    </dialog>
  );
}
