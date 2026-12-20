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
const AFTER_PLACE = /^(?:today|tomorrow|tonight|now|right|currently|please|like|and|this|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i;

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
