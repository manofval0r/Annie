/** Clock times in the person's own time zone. The server's clock is UTC. */

/** How far `tz` is ahead of UTC at that moment, in milliseconds. */
function offsetMs(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const wall = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return wall - Math.floor(at.getTime() / 1000) * 1000;
}

/** What the clock on the wall shows, as a Date whose UTC fields are the local ones. */
export function toWall(at: Date, tz: string): Date {
  return new Date(at.getTime() + offsetMs(tz, at));
}

/** The moment a wall clock in `tz` shows `wall`, using the offset in force on that day. */
export function fromWall(wall: Date, tz: string): Date {
  const guess = new Date(wall.getTime() - offsetMs(tz, wall));
  return new Date(wall.getTime() - offsetMs(tz, guess));
}

/** Midnight at the start of the person's day. */
export function dayStart(now: Date, tz: string): Date {
  const wall = toWall(now, tz);
  return fromWall(new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate())), tz);
}
