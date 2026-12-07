import type { DatabaseSync } from "node:sqlite";
import { listOAuthConnections } from "../auth/vault.js";
import { recallMemories } from "../core/memory.js";
import { fetchOpenMeteoWeather } from "./free-apis.js";
import { fetchUpcomingHolidays } from "./holidays.js";

/**
 * Builds a single-command Morning Daily Briefing combining scheduled reminders,
 * saved memory highlights, live Open-Meteo weather/UV/AQI, upcoming holidays, and linked accounts.
 */
export async function buildDailyBriefing(
  db: DatabaseSync,
  userId: string,
  now = new Date(),
  signal?: AbortSignal,
  countryCode = "PT"
): Promise<string> {
  const nowIso = now.toISOString();
  const horizonIso = new Date(now.getTime() + 48 * 3600_000).toISOString();
  const reminders = db
    .prepare(
      `SELECT title, event_at as eventAt
       FROM reminders
       WHERE user_id = ? AND status = 'scheduled' AND event_at >= ? AND event_at <= ?
       ORDER BY event_at ASC LIMIT 5`
    )
    .all(userId, nowIso, horizonIso) as Array<{ title: string; eventAt: string }>;

  const home = db
    .prepare("SELECT lat, lon FROM saved_places WHERE user_id = ? AND label = 'home'")
    .get(userId) as { lat: number; lon: number } | undefined;

  const lat = home?.lat ?? 38.7223;
  const lon = home?.lon ?? -9.1393;

  const [weather, holidays] = await Promise.all([
    fetchOpenMeteoWeather(lat, lon, signal),
    fetchUpcomingHolidays(countryCode, now, signal),
  ]);

  const memories = recallMemories(db, userId, "", 3);
  const connections = listOAuthConnections(db, userId);

  const parts: string[] = [];
  if (weather) {
    const extra = weather.aqiAdvisory ? ` (${weather.aqiAdvisory})` : "";
    parts.push(`Weather: ${weather.tempC}°C, ${weather.rainProbability}% rain — ${weather.summary}${extra}.`);
  } else {
    parts.push("Weather: unavailable right now.");
  }

  if (reminders.length > 0) {
    const list = reminders.map((r) => `${r.title} (${r.eventAt})`).join("; ");
    parts.push(`Upcoming (${reminders.length}): ${list}.`);
  } else {
    parts.push("Upcoming: no scheduled reminders in the next 48 hours.");
  }

  if (holidays[0]) {
    parts.push(`Holiday heads-up: ${holidays[0].name} on ${holidays[0].date}.`);
  }

  if (memories.length > 0) {
    parts.push(`Recent notes: ${memories.map((m) => m.content).join(" | ")}.`);
  }

  parts.push(`Linked accounts: ${connections.length}.`);
  return parts.join(" ");
}
