/** The few facts the phone's home-screen widget shows: the sky, the next event and when to leave. */
type Event = { title: string; start: string; location?: string | null };
type Place = { label: string; address: string | null; lat: number; lon: number };

/** The soonest event with a time that has not started. */
export function nextEvent<T extends Event>(events: T[], now: Date): T | null {
  return events.filter((e) => e.start.includes("T") && Date.parse(e.start) > now.getTime()).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0] ?? null;
}

/** Their own saved place that an event is at. An address is never looked up elsewhere: it may be private. */
export function savedPlaceFor(location: string | null | undefined, places: Place[]): Place | null {
  const at = (location ?? "").trim().toLowerCase();
  if (!at) return null;
  return places.find((p) => p.label.toLowerCase() === at || (p.address && p.address.length > 5 && at.includes(p.address.toLowerCase()))) ?? null;
}

/** Travel times are for walking, so past an hour there is nothing useful to say. */
export function leaveBy(at: string, walkMinutes: number | undefined): string | null {
  return walkMinutes && walkMinutes <= 60 ? new Date(Date.parse(at) - walkMinutes * 60_000).toISOString() : null;
}

/** WMO weather codes: 0 and 1 are clear, 51 and up are something falling. */
export function skyOf(code: number | undefined, rainProbability: number): "clear" | "cloud" | "rain" {
  if (code === undefined) return rainProbability >= 50 ? "rain" : "clear";
  return code >= 51 ? "rain" : code >= 2 ? "cloud" : "clear";
}
