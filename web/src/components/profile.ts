/** What Annie is told once and uses in every answer. `state` is missing while the server does not keep one yet. */
export type About = { state?: string; city: string; cinema: string };

export const STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT Abuja",
  "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau",
  "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

const send = (url: string, method: string, body: unknown) =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);

export const loadAbout = (): Promise<About | null> => fetch("/api/about").then((r) => (r.ok ? r.json() : null)).catch(() => null);

/** Each gives back null when it is saved, or what to tell the person. */
export async function saveAbout(change: Partial<About>): Promise<string | null> {
  return (await send("/api/about", "PUT", change))?.ok ? null : "Couldn’t save. Try again.";
}
export async function saveName(name: string): Promise<string | null> {
  const res = await send("/api/me/name", "POST", { name });
  if (res?.ok) return null;
  return (await res?.json().catch(() => null))?.error ?? "Couldn’t save. Try again.";
}

const SEEN = "annie-onboarded";
/** Answered, skipped, or asked by one of the older welcomes: never again on this browser. */
export function welcomed(store: Pick<Storage, "getItem">, userId: string): boolean {
  try { return !!(store.getItem(SEEN) || store.getItem(`annie-named:${userId}`)); } catch { return true; }
}
export function setWelcomed(store: Pick<Storage, "setItem">) {
  try { store.setItem(SEEN, "1"); } catch { /* a private window: nothing can be kept */ }
}
