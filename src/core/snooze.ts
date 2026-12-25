/** "Snooze", "remind me again in an hour": how many minutes to push the last reminder back, or null. */
export function snoozeMinutes(text: string): number | null {
  const m = text
    .trim()
    .match(/^(?:please )?(?:snooze(?: it| that| the reminder)?(?: for)?|remind me again)(?: (?:(?:in )?(\d{1,3}|an?|half an) ?(minutes?|mins?|hours?|hrs?|days?)|(tomorrow)))?(?: please)?[.!]?$/i);
  if (!m) return null;
  if (m[3]) return 24 * 60;
  if (!m[1]) return 10;
  const n = /half/i.test(m[1]) ? 0.5 : /^an?$/i.test(m[1]) ? 1 : Number(m[1]);
  const unit = m[2].toLowerCase();
  const minutes = n * (unit.startsWith("d") ? 1440 : unit.startsWith("h") ? 60 : 1);
  return minutes >= 1 && minutes <= 30 * 1440 ? Math.round(minutes) : null;
}
