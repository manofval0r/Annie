/** Weather questions answered with a card, from the keyless Open-Meteo data Annie already uses. */
export interface WeatherData {
  tempC: number;
  rainProbability: number;
  summary: string;
  uvIndex?: number;
  aqiAdvisory?: string;
}

const PLACE = String.raw`([A-Z][\p{L}'.-]*(?:\s+[A-Z][\p{L}'.-]*){0,3})`;
const IN_PLACE = /\b(?:in|for|at)\s+([\p{L}][\p{L}'.-]*(?:\s+[\p{L}][\p{L}'.-]*){0,3})/iu;
// Words that follow "in" or "for" without naming anywhere.
const NOT_A_PLACE = /^(?:the|a|an|my|me|this|that|here|celsius|fahrenheit|general|case)$/i;
const AFTER_PLACE = /^(?:on|today|tomorrow|tonight|now|right|currently|please|like|and|this|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i;

/** "port harcourt today" is "Port Harcourt". Null when the words name nowhere. */
function placeName(words: string): string | null {
  const all = words.replace(/[.'-]+$/, "").split(/\s+/);
  const stop = all.findIndex((w) => AFTER_PLACE.test(w));
  const kept = stop === -1 ? all : all.slice(0, stop);
  if (!kept.length || NOT_A_PLACE.test(kept[0])) return null;
  return kept.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
const PLACE_WEATHER = new RegExp(String.raw`^${PLACE}\s+(?:weather|forecast)\b`, "u");
const ASKS_WEATHER =
  /\b(?:what(?:'s| is) the weather|weather(?: in| for| here| today| like| now)?|weather forecast|will it rain|is it going to rain|going to rain|how (?:hot|cold|warm) is it)\b/i;
const NOT_A_QUESTION =
  /\b(?:remind|poem|story|song|essay|schedule|alert me|notify|if the weather|whether|tomorrow|tonight|next week|this weekend|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i;

/** Returns the named place, `{place: null}` for "where I am", or null when this is not a weather question. */
export function parseWeatherQuestion(text: string): { place: string | null } | null {
  const t = text.trim();
  if (!ASKS_WEATHER.test(t) || NOT_A_QUESTION.test(t)) return null;
  const named = PLACE_WEATHER.exec(t) ?? IN_PLACE.exec(t);
  const place = named ? placeName(named[1]) : null;
  if (place) return { place };
  return /\b(?:weather|forecast|rain|temperature|hot|cold|warm)\b/i.test(t) ? { place: null } : null;
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
/** "Will it rain in Ibadan tomorrow": the place, and how many days ahead. Null when no coming day is named. */
export function askedForecast(text: string, today: string): { place: string | null; ahead: number } | null {
  const t = text.trim();
  if (!/\b(?:weather|forecast|rain(?:ing|y)?|umbrella|how (?:hot|cold|warm))\b/i.test(t) || /\b(?:remind|poem|story|song|essay|alert me|notify|if it rains|if the weather|every)\b/i.test(t)) return null;
  const day = /\b(?:(sunday|monday|tuesday|wednesday|thursday|friday|saturday)|tomorrow)\b/i.exec(t);
  if (!day) return null;
  const ahead = day[1] ? (DAYS.indexOf(day[1].toLowerCase()) - new Date(today + "T12:00:00Z").getUTCDay() + 7) % 7 : 1;
  const named = PLACE_WEATHER.exec(t) ?? IN_PLACE.exec(t);
  return { place: named ? placeName(named[1]) : null, ahead };
}

const SKY: Array<[number, string]> = [[0, "clear"], [2, "partly cloudy"], [3, "cloudy"], [48, "foggy"], [57, "drizzle"], [67, "rain"], [77, "snow"], [82, "rain showers"], [86, "snow showers"], [99, "thunderstorms"]];
/** The forecast for one coming day, in one line. Null when the service gave none. */
export async function dayForecast(name: string, lat: number, lon: number, ahead: number, timeZone: string): Promise<string | null> {
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum&timezone=${encodeURIComponent(timeZone)}&forecast_days=8`, { signal: AbortSignal.timeout(6_000), redirect: "manual" }).catch(() => null);
  const d = res?.ok ? ((await res.json().catch(() => null)) as { daily?: Record<string, Array<number | string | null>> } | null)?.daily : null;
  const at = (k: string) => d?.[k]?.[ahead];
  const [code, high, low, chance, mm] = ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_probability_max", "precipitation_sum"].map(at);
  if (typeof code !== "number" || typeof high !== "number" || typeof low !== "number" || typeof chance !== "number") return null;
  const date = new Date(`${at("time")}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const sky = SKY.find(([to]) => code <= to)?.[1] ?? "";
  return `**${name}, ${date}:** ${chance}% chance of rain, ${sky}, ${Math.round(low)} to ${Math.round(high)}°C${typeof mm === "number" && mm >= 0.5 ? `, about ${Math.round(mm)} mm of rain` : ""}.`;
}

/** "In Lagos", right after a weather question that named nowhere. */
export function weatherFollowUp(text: string, previous: string | undefined): { place: string } | null {
  const m = text.trim().match(/^(?:in|at|for)\s+([\p{L}][\p{L}'., -]{1,40}?)[.?!]*$/iu);
  if (!m || !previous || parseWeatherQuestion(previous)?.place !== null) return null;
  const words = m[1].split(",")[0];
  if (words.trim().split(/\s+/).length > 3 || /\b(?:minutes?|hours?|days?|weeks?)\b/i.test(words)) return null;
  const place = placeName(words);
  return place ? { place } : null;
}

export function buildWeatherCard(place: string, w: WeatherData, asOf: string) {
  const card = {
    type: "weather" as const,
    place,
    tempC: w.tempC,
    rainProbability: w.rainProbability,
    summary: w.summary,
    ...(typeof w.uvIndex === "number" ? { uvIndex: w.uvIndex } : {}),
    ...(w.aqiAdvisory ? { airNote: w.aqiAdvisory } : {}),
    asOf,
  };
  const text = `It is **${w.tempC}°C** in **${place}** right now, with a ${w.rainProbability}% chance of rain (${w.summary}).`;
  return { card, text };
}
