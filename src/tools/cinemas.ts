import { isPrivateHost } from "../core/policy.js";

/**
 * Supported cinemas. Two kinds:
 *  - "agent":   the cinema runs an A2A agent Annie can talk to (real seats).
 *  - "website": no agent; Annie books through the cinema's own website, in the background.
 * The list comes from the CINEMAS env var (JSON array), so adding a cinema needs no code change.
 */
export type CinemaKind = "agent" | "website";

export interface CinemaEntry {
  id: string;
  name: string;
  kind: CinemaKind;
  aliases: string[];
  agentUrl?: string;
  siteUrl?: string;
  default?: boolean;
}

function safeHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || isPrivateHost(u.hostname)) return undefined;
    return u.toString();
  } catch {
    return undefined;
  }
}

export function parseCinemaRegistry(raw: string | undefined): CinemaEntry[] {
  if (!raw?.trim()) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];

  const out: CinemaEntry[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const e = item as Record<string, unknown>;
    if (typeof e.id !== "string" || typeof e.name !== "string" || !e.id || !e.name) continue;
    if (e.kind !== "agent" && e.kind !== "website") continue;
    const agentUrl = e.kind === "agent" ? safeHttpsUrl(e.agentUrl) : undefined;
    const siteUrl = e.kind === "website" ? safeHttpsUrl(e.siteUrl) : undefined;
    if (e.kind === "agent" && !agentUrl) continue;
    if (e.kind === "website" && !siteUrl) continue;
    const aliases = Array.isArray(e.aliases)
      ? e.aliases.filter((a): a is string => typeof a === "string" && a.trim().length > 0)
      : [];
    out.push({
      id: e.id,
      name: e.name,
      kind: e.kind,
      aliases: [e.name, ...aliases].map((a) => a.toLowerCase()),
      agentUrl,
      siteUrl,
      default: e.default === true && !out.some((c) => c.default),
    });
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface CinemaPick {
  cinema?: CinemaEntry;
  /** true when the user named no cinema and the default was used */
  viaDefault: boolean;
}

export function pickCinema(prompt: string, registry: CinemaEntry[]): CinemaPick {
  const text = prompt.toLowerCase();
  for (const cinema of registry) {
    for (const alias of cinema.aliases) {
      if (new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(alias)}(?![\\p{L}\\p{N}])`, "u").test(text)) {
        return { cinema, viaDefault: false };
      }
    }
  }
  const fallback = registry.find((c) => c.default);
  return fallback ? { cinema: fallback, viaDefault: true } : { viaDefault: false };
}

/** The built-in demo agents run inside this Worker. They invent venues and seats, so they never produce a real booking. */
export function isDemoAgentUrl(url: string): boolean {
  try {
    return /\/a2a\/(?:cinema|restaurant)\/?$/.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

export type CinemaRoute =
  | { route: "agent"; cinema: CinemaEntry; agentUrl: string; viaDefault: boolean }
  | { route: "website"; cinema: CinemaEntry; siteUrl: string; viaDefault: boolean }
  | { route: "none" };

const CINEMA_WORDS = /\b(?:cinema|cinemas|movie|movies|film|films|imax|screening|showtime|showtimes|ticket|tickets)\b/i;
const NOT_CINEMA = /\b(?:restaurant|table for|dinner|lunch|brunch|reservation)\b/i;

/** Decides how a cinema request is booked: through the cinema's agent, or through its website. */
export function routeCinemaBooking(prompt: string, registry: CinemaEntry[]): CinemaRoute {
  const pick = pickCinema(prompt, registry);
  const named = pick.cinema && !pick.viaDefault;
  if (!pick.cinema) return { route: "none" };
  if (!named && (!CINEMA_WORDS.test(prompt) || NOT_CINEMA.test(prompt))) return { route: "none" };
  if (pick.cinema.kind === "agent" && pick.cinema.agentUrl && !isDemoAgentUrl(pick.cinema.agentUrl)) {
    return { route: "agent", cinema: pick.cinema, agentUrl: pick.cinema.agentUrl, viaDefault: pick.viaDefault };
  }
  if (pick.cinema.kind === "website" && pick.cinema.siteUrl) {
    return { route: "website", cinema: pick.cinema, siteUrl: pick.cinema.siteUrl, viaDefault: pick.viaDefault };
  }
  return { route: "none" };
}
