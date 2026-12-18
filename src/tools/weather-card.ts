/** Weather questions answered with a card, from the keyless Open-Meteo data Annie already uses. */
export interface WeatherData {
  tempC: number;
  rainProbability: number;
  summary: string;
  uvIndex?: number;
  aqiAdvisory?: string;
}

const PLACE = String.raw`([A-Z][\p{L}'.-]*(?:\s+[A-Z][\p{L}'.-]*){0,3})`;
const IN_PLACE = new RegExp(String.raw`\b(?:in|for|at)\s+${PLACE}`, "u");
const PLACE_WEATHER = new RegExp(String.raw`^${PLACE}\s+(?:weather|forecast)\b`, "u");
const ASKS_WEATHER =
  /\b(?:what(?:'s| is) the weather|weather(?: in| for| here| today| like| now)?|weather forecast|will it rain|is it going to rain|going to rain|how (?:hot|cold|warm) is it)\b/i;
const NOT_A_QUESTION =
  /\b(?:remind|poem|story|song|essay|schedule|alert me|notify|if the weather|whether|tomorrow|tonight|next week|this weekend|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i;
const NOW_WORDS = new Set(["Today", "Tomorrow", "Tonight", "Now", "Right", "Here", "This", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);

/** Returns the named place, `{place: null}` for "where I am", or null when this is not a weather question. */
export function parseWeatherQuestion(text: string): { place: string | null } | null {
  const t = text.trim();
  if (!ASKS_WEATHER.test(t) || NOT_A_QUESTION.test(t)) return null;
  const named = PLACE_WEATHER.exec(t) ?? IN_PLACE.exec(t);
  if (named) {
    // "in Lagos today" must not pull "Today" into the name.
    const place = named[1].split(/\s+/).filter((w, i) => !(i > 0 && NOW_WORDS.has(w))).join(" ");
    if (place && !NOW_WORDS.has(place)) return { place };
  }
  return /\b(?:weather|forecast|rain|temperature|hot|cold|warm)\b/i.test(t) ? { place: null } : null;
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
