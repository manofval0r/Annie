import { PlanUsage } from "../components/PlanUsage";
import { useState } from "react";
import { Download, KeyRound, LogOut, Trash2 } from "lucide-react";
import { SettingsPrefs } from "./SettingsPrefs";
import { getLook, setLook, type Look } from "../theme";

/**
 * Settings, as far as the website has settings today: who is signed in, and what happens to your data.
 * More arrives here as it is built (quiet hours dial, brief sections, theme). Same order as the app.
 */
interface SettingsViewProps {
  me: { userId: string; authenticated: boolean; name: string; email: string | null } | null;
  passkeyBusy: boolean;
  onSignIn: () => void;
  onPasskeySignIn: () => void;
  onPasskeyRegister: () => void;
  onSignOut: () => void;
  onDownload: () => void;
  onDelete: () => void;
}

const PHRASE = "DELETE MY ACCOUNT";

function Row({ title, line, children }: { title: string; line: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t border-[var(--a-line)] px-4 py-3 first:border-t-0">
      <div className="min-w-0 flex-1">
        <div className="text-[15.5px] font-extrabold">{title}</div>
        <div className="text-[13.5px] font-semibold leading-snug text-[var(--a-mute)]">{line}</div>
      </div>
      {children}
    </div>
  );
}

const pill =
  "inline-flex min-h-[var(--a-hit)] items-center gap-2 rounded-full border border-[var(--a-edge)] px-4 text-[14px] font-extrabold transition-colors hover:bg-[var(--a-ink)]/8 disabled:opacity-50";

export function SettingsView({ me, passkeyBusy, onSignIn, onPasskeySignIn, onPasskeyRegister, onSignOut, onDownload, onDelete }: SettingsViewProps) {
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState("");
  const signedIn = Boolean(me?.authenticated);
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 pb-28 pt-20 text-[var(--a-ink)] md:pt-24">
      <h1 className="px-2 text-[42px] font-black leading-none tracking-[-0.04em]">Settings</h1>

      <section aria-labelledby="set-account" className="mt-8">
        <h2 id="set-account" className="px-2 pb-2.5 text-[19px] font-extrabold">Account</h2>
        <div className="overflow-hidden rounded-[var(--a-r-card)] bg-[var(--a-card)]">
          <div className="px-4 py-4">
            <div className="text-[22px] font-black leading-tight">{signedIn ? me?.name : "You are not signed in"}</div>
            <div className="text-[14px] font-semibold text-[var(--a-mute)]">{signedIn ? me?.email ?? "Signed in" : "Sign in to keep your chats and what Annie looks after."}</div>
          </div>
          {signedIn ? (
            <>
              <Row title="Passkey" line="Sign in with your face or finger">
                <button type="button" disabled={passkeyBusy} onClick={onPasskeyRegister} className={pill}>
                  <KeyRound className="h-4 w-4" /> Add
                </button>
              </Row>
              <Row title="Sign out" line="Back to the start. Your data stays.">
                <button type="button" onClick={onSignOut} className={pill}>
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </Row>
            </>
          ) : (
            <div className="flex flex-wrap gap-2 border-t border-[var(--a-line)] px-4 py-3">
              <button type="button" onClick={onSignIn} className={`${pill} bg-[var(--a-inv)] text-[var(--a-on)]`}>Sign in with Google</button>
              <button type="button" disabled={passkeyBusy} onClick={onPasskeySignIn} className={pill}>
                <KeyRound className="h-4 w-4" /> {passkeyBusy ? "Checking…" : "Use a passkey"}
              </button>
            </div>
          )}
        </div>
      </section>

      <LookSection />

      <div className="mt-8"><PlanUsage email={me?.email} /></div>

      {signedIn && <SettingsPrefs />}

      {signedIn && (
        <section aria-labelledby="set-data" className="mt-8">
          <h2 id="set-data" className="px-2 pb-2.5 text-[19px] font-extrabold">Your data</h2>
          <div className="overflow-hidden rounded-[var(--a-r-card)] bg-[var(--a-card)]">
            <Row title="Download my data" line="Chats, reminders, notes, connections and saved places, in one file.">
              <button type="button" onClick={onDownload} className={pill}>
                <Download className="h-4 w-4" /> Download
              </button>
            </Row>
            <div className="border-t border-[var(--a-line)] px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[15.5px] font-extrabold text-[var(--a-err)]">Delete my account</div>
                  <div className="text-[13.5px] font-semibold leading-snug text-[var(--a-mute)]">Everything Annie knows about you, gone for good.</div>
                </div>
                {!deleting && (
                  <button type="button" onClick={() => setDeleting(true)} className={`${pill} text-[var(--a-err)]`}>
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                )}
              </div>
              {deleting && (
                <div className="mt-4 rounded-[var(--a-r-inner)] bg-[var(--a-mod)] p-4">
                  <p className="text-[14.5px] font-bold leading-snug">This removes, for good:</p>
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[14px] font-semibold text-[var(--a-mute)]">
                    <li>every chat and message</li>
                    <li>reminders, notes and saved places</li>
                    <li>your connections to Google and other services</li>
                    <li>your paired devices and passkeys</li>
                  </ul>
                  <p className="mt-3 text-[13.5px] font-semibold text-[var(--a-mute)]">It can’t be undone. Download your data first if you want a copy.</p>
                  <label className="mt-3 block text-[13.5px] font-extrabold">
                    Type {PHRASE} to confirm
                    <input
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      className="mt-1.5 block min-h-[var(--a-hit)] w-full rounded-[var(--a-r-inner)] border border-[var(--a-edge)] bg-[var(--a-bg)] px-3 font-mono text-[14px] font-bold tracking-wide text-[var(--a-ink)]"
                    />
                  </label>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={typed.trim() !== PHRASE}
                      onClick={onDelete}
                      className="inline-flex min-h-[var(--a-hit)] flex-1 items-center justify-center rounded-full bg-[var(--a-err)] px-4 text-[14px] font-black text-[#1b0d0c] transition-opacity disabled:opacity-40"
                    >
                      Delete everything
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleting(false);
                        setTyped("");
                      }}
                      className={`${pill} flex-1 justify-center`}
                    >
                      Keep my account
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

const LOOKS: Array<{ id: Look; label: string; note: string }> = [
  { id: "dark", label: "Dark", note: "How Annie has always looked." },
  { id: "light", label: "Light", note: "White pages, for bright rooms." },
  { id: "system", label: "System", note: "Follows your phone or computer." },
];

/** Dark, light, or whatever the device is set to. Kept on this device only, and takes effect at once. */
function LookSection() {
  const [look, setLookState] = useState<Look>(getLook);
  return (
    <section aria-labelledby="set-look" className="mt-8">
      <h2 id="set-look" className="px-2 pb-2.5 text-[19px] font-extrabold">Look</h2>
      <div className="rounded-[var(--a-r-card)] bg-[var(--a-card)] p-3">
        <div role="radiogroup" aria-labelledby="set-look" className="grid grid-cols-3 gap-1.5 rounded-full bg-[var(--a-bg)] p-1.5">
          {LOOKS.map((l) => {
            const on = look === l.id;
            return (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setLook(l.id);
                  setLookState(l.id);
                }}
                className={`min-h-[44px] rounded-full px-3 text-[14.5px] font-extrabold transition-colors duration-[var(--a-t1)] ${
                  on ? "bg-[var(--a-inv)] text-[var(--a-on)]" : "text-[var(--a-mute)] hover:text-[var(--a-ink)]"
                }`}
              >
                {l.label}
              </button>
            );
          })}
        </div>
        <p className="px-2 pt-2.5 text-[13.5px] font-semibold text-[var(--a-mute)]">{LOOKS.find((l) => l.id === look)?.note}</p>
      </div>
    </section>
  );
}
