/**
 * What is really on at Nigerian cinemas, from each cinema's own public page. Search engines seldom have these,
 * so the addresses are kept here. Nothing is ever guessed: a cinema whose page cannot be read is said to be so.
 */
import { pageWords, readPage } from "./read-page.js";

export { pageWords };

interface Venue {
  name: string;
  city: string;
  also: RegExp;
  url: string;
}

const S = "https://silverbirdcinemas.com/cinema";
const G = "https://genesiscinemas.com";
export const VENUES: Venue[] = [
  { name: "Silverbird Ikeja City Mall", city: "lagos", also: /silverbird|ikeja|\bicm\b/i, url: `${S}/ikeja/` },
  { name: "Silverbird Galleria, Victoria Island", city: "lagos", also: /silverbird|galleria|victoria island|\bvi\b/i, url: `${S}/galleria/` },
  { name: "Silverbird SEC, Abuja", city: "abuja", also: /silverbird|\bsec\b/i, url: `${S}/sec-abuja/` },
  { name: "Silverbird Jabi Lake Mall, Abuja", city: "abuja", also: /silverbird|jabi/i, url: `${S}/jabi/` },
  { name: "Silverbird Galaxy Mall, Kaduna", city: "kaduna", also: /silverbird|galaxy/i, url: `${S}/kaduna/` },
  { name: "Genesis Maryland Mall", city: "lagos", also: /genesis|maryland/i, url: `${G}/maryland-mall-maryland/` },
  { name: "Genesis Festival Mall, Festac", city: "lagos", also: /genesis|festac|festival mall/i, url: `${G}/festival-mall-festac-lagos/` },
  { name: "Genesis Freedom Way, Lekki", city: "lagos", also: /genesis|lekki/i, url: `${G}/freedom-way-lekki/` },
  { name: "Genesis Ceddi Plaza, Abuja", city: "abuja", also: /genesis|ceddi/i, url: `${G}/ceddi-plaza-abuja/` },
  { name: "Genesis Port Harcourt", city: "port harcourt", also: /genesis|port harcourt/i, url: `${G}/genesis-center-port-harcourt/` },
  { name: "Genesis Benin City", city: "benin", also: /genesis|benin/i, url: `${G}/gdc-benin-city/` },
  { name: "Genesis Owerri Mall", city: "owerri", also: /genesis|owerri/i, url: `${G}/owerri-mall-owerri/` },
  { name: "Genesis Warri Delta Mall", city: "warri", also: /genesis|warri|effurun/i, url: `${G}/warri-delta-mall-effurun/` },
  { name: "Genesis Asaba Mall", city: "asaba", also: /genesis|asaba/i, url: `${G}/asaba-mall-delta-state/` },
];

const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The cinemas a place means: the ones it names, or else every one in its city. Lagos when it says neither. */
export function venuesFor(place: string): Venue[] {
  const cities = [...new Set(VENUES.map((v) => v.city))].filter((c) => plain(place).includes(c));
  const inCity = cities.length ? VENUES.filter((v) => cities.includes(v.city)) : VENUES;
  const area = inCity.filter((v) => /ikeja|galleria|victoria|\bvi\b|\bicm\b|\bsec\b|jabi|maryland|festac|lekki|ceddi/i.test(place) && v.also.test(place.replace(/silverbird|genesis/gi, "")));
  if (area.length) return area;
  const named = inCity.filter((v) => v.also.test(place));
  if (named.length) return cities.length ? named : named.filter((v) => v.city === "lagos").concat(named.filter((v) => v.city !== "lagos")).slice(0, 4);
  return cities.length ? inCity : VENUES.filter((v) => v.city === "lagos");
}

const TIME = /\b\d{1,2}[:.]\d{2}\s?(?:am|pm)?\b/i;

/** The lines a cinema's page gives for one film: its times, up to where the next film starts. Null if it is not listed. */
export function filmTimes(page: string, film: string): string | null {
  // "Dune: Part Two" or "Dune (2026)" is still the Dune that is on: the exact title first, then its main name.
  const main = plain(film.split(/[:(–]| - |\bpart\b/i)[0]);
  return timesOf(page, plain(film)) ?? (main.length > 2 ? timesOf(page, main) : null);
}

function timesOf(page: string, want: string): string | null {
  if (!want) return null;
  const lines = page.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = plain(lines[i]);
    if (!` ${line} `.includes(` ${want} `) || line.length > want.length + 40) continue;
    const block: string[] = [];
    for (let n = i + 1; n < Math.min(lines.length, i + 60); n++) {
      if (/^## /.test(lines[n]) && block.some((b) => TIME.test(b))) break;
      if (/^\W*release:/i.test(lines[n])) break;
      block.push(lines[n]);
    }
    // Genesis prints every time twice, with a part of the day that is often wrong.
    const said = block
      .filter((b) => TIME.test(b) || /to be updated|showtime|sold out|^\W*(?:mon|tue|wed|thu|fri|sat|sun)/i.test(b))
      .map((b) => b.replace(/\b(?:morning|afternoon|evening|night) show\b/gi, "").replace(/\s+/g, " ").replace(/^[-#\s]+/, "").trim());
    const kept = [...new Set(said.flatMap((b) => (/^(?:\d{1,2}[:.]\d{2}\s?)+$/.test(b) ? b.split(" ") : [b])))].filter(Boolean);
    if (kept.some((b) => TIME.test(b) || /to be updated/i.test(b))) return `"${lines[i].replace(/^[-#\s]+/, "").trim()}" ${kept.join(" ").slice(0, 400)}`;
  }
  return null;
}

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** "THUR: 12:30pm" becomes "Thursday 24 December (today): 12:30pm", so nobody has to work out the date. */
export function datedDays(times: string, today: Date): string {
  const name = (d: string) => {
    const ahead = (DAYS.indexOf(d.slice(0, 3).toLowerCase()) - today.getUTCDay() + 7) % 7;
    const on = new Date(today.getTime() + ahead * 86_400_000).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
    return ahead === 0 ? `${on} (today)` : on;
  };
  const day = "(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*";
  return times.replace(new RegExp(`\\b(${day})(?:\\s*(-|to|–|&|,)\\s*(${day}))?\\s*:`, "gi"), (_, a: string, sep?: string, b?: string) => `${name(a)}${b ? (sep === "&" || sep === "," ? " and " : " to ") + name(b) : ""}:`);
}

/** The films on a cinema's page: the headings that have times under them. */
export function filmsOn(page: string): string[] {
  return [...new Set(page.split(/\n(?=## )/).filter((b) => TIME.test(b)).map((b) => b.match(/^## (.{2,70})$/m)?.[1].trim() ?? ""))].filter(Boolean).slice(0, 14);
}

/** Every listed time for a film near a place, or what is on when no film is named. */
export async function showtimes(film: string, place: string, now: Date, timeZone: string, read: typeof readPage = readPage): Promise<string> {
  // The date where they are, held as midnight UTC so day sums cannot slip.
  const today = new Date(`${now.toLocaleDateString("en-CA", { timeZone })}T00:00:00Z`);
  const clock = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
  const venues = venuesFor(place).slice(0, 6);
  const found = await Promise.all(
    venues.map(async (v) => {
      try {
        const page = await read(v.url, { maxChars: 60_000 });
        if (!film.trim()) return `${v.name}: now showing ${filmsOn(page.text).join(", ") || "nothing I could read"} (${v.url})`;
        const times = filmTimes(page.text, film);
        return times ? `${v.name}: ${datedDays(times, today)} (${v.url})` : `${v.name}: ${film} is not listed; showing ${filmsOn(page.text).join(", ") || "nothing I could read"} (${v.url})`;
      } catch {
        return `${v.name}: its page did not open just now (${v.url})`;
      }
    })
  );
  return [
    `From the cinemas' own pages, read just now. It is ${clock} on ${today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}. A time with no day beside it is for today; times before ${clock} today have gone. "To be updated" means the cinema has not published that day yet.`,
    ...found,
    ...(/lagos|filmhouse|imax/i.test(place) || !place.trim() ? ["Filmhouse and IMAX times are only on their own site: https://www.filmhouseng.com"] : []),
  ].join("\n");
}
