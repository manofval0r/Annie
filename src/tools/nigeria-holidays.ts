/** Nigeria's public holidays, worked out here: the free service has no Eid or Mawlid. */
import type { PublicHoliday } from "./holidays.js";

const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1));
}

/** Every day of the year that is one of these in the Islamic calendar: "10-1" is 1 Shawwal. */
function islamic(y: number, wanted: Record<string, string>): PublicHoliday[] {
  const f = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "numeric", timeZone: "UTC" });
  // A runtime without this calendar quietly uses the ordinary one, which would put Eid on 1 October.
  if (!f.resolvedOptions().calendar.startsWith("islamic")) return [];
  const out: PublicHoliday[] = [];
  for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 86_400_000) {
    const p = f.formatToParts(t);
    const name = wanted[`${p.find((x) => x.type === "month")?.value}-${p.find((x) => x.type === "day")?.value}`];
    if (name) out.push({ date: new Date(t).toISOString().slice(0, 10), name });
  }
  return out;
}

export function nigeriaHolidays(y: number): PublicHoliday[] {
  const e = easter(y).getTime();
  const at = (n: number) => new Date(e + n * 86_400_000).toISOString().slice(0, 10);
  const moon = " (expected, depends on the moon)";
  return [
    { date: day(y, 1, 1), name: "New Year's Day" },
    { date: at(-2), name: "Good Friday" },
    { date: at(1), name: "Easter Monday" },
    { date: day(y, 5, 1), name: "Workers' Day" },
    { date: day(y, 6, 12), name: "Democracy Day" },
    { date: day(y, 10, 1), name: "Independence Day" },
    { date: day(y, 12, 25), name: "Christmas Day" },
    { date: day(y, 12, 26), name: "Boxing Day" },
    ...islamic(y, { "10-1": `Eid al-Fitr${moon}`, "10-2": `Eid al-Fitr holiday${moon}`, "12-10": `Eid al-Adha${moon}`, "12-11": `Eid al-Adha holiday${moon}`, "3-12": `Eid al-Mawlid${moon}` }),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

const ASKED: Array<[RegExp, RegExp]> = [
  [/\b(?:eid[ -]?(?:al|el|ul)?[ -]?fitr|small sallah)\b/i, /^Eid al-Fitr \(/],
  [/\b(?:eid[ -]?(?:al|el|ul)?[ -]?(?:adha|kabir)|big sallah|ileya)\b/i, /^Eid al-Adha \(/],
  [/\b(?:mawlid|maulud|maulid)\b/i, /Mawlid/],
  [/\b(?:eid|sallah)\b/i, /^Eid al-(?:Fitr|Adha) \(/],
  [/\bgood friday\b/i, /Good Friday/],
  [/\beaster\b/i, /Easter/],
  [/\bdemocracy day\b/i, /Democracy/],
  [/\bindependence day\b/i, /Independence/],
  [/\bworkers'? day\b/i, /Workers/],
];

/** "When is Eid?": the next one of that name. */
export function whenIs(text: string, now: Date): PublicHoliday | null {
  if (text.length > 80 || !/^(?:and\s+|so\s+)?(?:when(?:'s| is| will)|what (?:day|date)(?:'s| is)|how (?:long|many days) (?:to|till|until|before))\b/i.test(text.trim())) return null;
  const which = ASKED.find(([re]) => re.test(text))?.[1];
  const today = now.toISOString().slice(0, 10);
  const all = [...nigeriaHolidays(now.getUTCFullYear()), ...nigeriaHolidays(now.getUTCFullYear() + 1)];
  return (which && all.find((h) => h.date >= today && which.test(h.name))) || null;
}
