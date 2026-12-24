import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getOAuthToken, saveOAuthConnection } from "../auth/vault.js";
import { isUrlAllowed } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";

export interface GmailSummary {
  mode: "live" | "sandbox";
  summary: string;
}

const oauthStates = new Map<string, { userId: string; expiresAt: number }>();

function combineSignal(signal?: AbortSignal, timeoutMs = 8_000): AbortSignal {
  const t = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, t]) : t;
}

/**
 * Fetches recent unread Gmail messages concurrently using server-side OAuth token from vault.
 * Sanitises subjects/snippets through sanitiseExternalData to block indirect prompt injection.
 */
export async function fetchGmailInbox(
  db: DatabaseSync,
  userId: string,
  signal?: AbortSignal
): Promise<GmailSummary> {
  const token = getOAuthToken(db, userId, "google_gmail");
  if (!token || token.startsWith("sandbox_")) {
    return {
      mode: "sandbox",
      summary:
        "Gmail (sandbox, shared across Web + Telegram + WhatsApp): 2 unread — (1) Fiber Broadband renewal notice (EUR 45 -> EUR 54), (2) University lab reminder for Tuesday 18:00.",
    };
  }

  const listUrl = "https://gmail.googleapis.com/gmail/v1/users/me/messages?q=is:unread&maxResults=3";
  if (!isUrlAllowed(listUrl).allowed) throw new Error("SSRF blocked Gmail");
  const combined = combineSignal(signal);

  try {
    const listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${token}` },
      signal: combined,
      redirect: "manual",
    });
    if (!listRes.ok) {
      return { mode: "sandbox", summary: `Gmail returned HTTP ${listRes.status}. Reconnect Google in Accounts.` };
    }
    const listData = (await listRes.json()) as { messages?: Array<{ id?: string }> };
    const ids = (listData.messages ?? [])
      .map((m) => m.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0)
      .slice(0, 3);
    if (ids.length === 0) return { mode: "live", summary: "Gmail inbox: 0 unread messages." };

    const results = await Promise.all(
      ids.map(async (id) => {
        const msgUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From`;
        if (!isUrlAllowed(msgUrl).allowed) return null;
        const mRes = await fetch(msgUrl, {
          headers: { Authorization: `Bearer ${token}` },
          signal: combined,
          redirect: "manual",
        });
        if (!mRes.ok) return null;
        const mData = (await mRes.json()) as {
          snippet?: string;
          payload?: { headers?: Array<{ name: string; value: string }> };
        };
        const subj =
          mData.payload?.headers?.find((h) => h.name.toLowerCase() === "subject")?.value || "(no subject)";
        return sanitiseExternalData(`${subj}: ${mData.snippet || ""}`).clean.slice(0, 110);
      })
    );

    const snippets = results.filter((s): s is string => Boolean(s));
    if (snippets.length === 0) {
      return { mode: "sandbox", summary: "Could not read Gmail message metadata; try reconnecting Google." };
    }
    return { mode: "live", summary: `Gmail unread (${snippets.length}): ${snippets.join(" | ")}` };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { mode: "sandbox", summary: "Gmail request failed or timed out." };
  }
}

/**
 * Creates a real Google Calendar event via Calendar API v3 when the user has a live OAuth token.
 */
export async function createGoogleCalendarEvent(
  accessToken: string,
  title: string,
  eventAtIso: string,
  location?: string | null,
  signal?: AbortSignal,
  /** Our own id for the event (0-9, a-v), so Undo can find it again. */
  eventId?: string
): Promise<{ created: boolean; htmlLink?: string }> {
  if (!accessToken || accessToken.startsWith("sandbox_") || accessToken.startsWith("sandbox-")) {
    return { created: false };
  }
  const url = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
  if (!isUrlAllowed(url).allowed) return { created: false };

  const startMs = Date.parse(eventAtIso);
  if (!Number.isFinite(startMs)) return { created: false };
  const endIso = new Date(startMs + 3600_000).toISOString();

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        id: eventId,
        summary: title.slice(0, 200),
        location: location || undefined,
        start: { dateTime: eventAtIso },
        end: { dateTime: endIso },
      }),
      signal: combineSignal(signal),
      redirect: "manual",
    });
    if (!res.ok) return { created: false };
    const data = (await res.json()) as { htmlLink?: string };
    return { created: true, htmlLink: data.htmlLink };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { created: false };
  }
}

/**
 * Generates a CSRF-protected Google OAuth 2.0 consent URL with a single-use random state nonce.
 */
export function buildGoogleOAuthUrl(userId: string): string | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || "http://localhost:3000/auth/google/callback";
  if (!clientId) return null;

  const now = Date.now();
  for (const [k, v] of oauthStates) {
    if (v.expiresAt < now) oauthStates.delete(k);
  }
  const state = randomBytes(16).toString("hex");
  oauthStates.set(state, { userId, expiresAt: now + 10 * 60_000 });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: [
      "openid",
      "email",
      "profile",
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/calendar.events",
      "https://www.googleapis.com/auth/webmasters.readonly",
    ].join(" "),
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Verifies single-use CSRF state, exchanges authorization code at Google's token endpoint,
 * and stores encrypted tokens in the shared vault.
 */
export async function completeGoogleOAuthCallback(
  db: DatabaseSync,
  code: string,
  state: string
): Promise<{ ok: boolean; userId?: string; error?: string }> {
  const entry = oauthStates.get(state);
  oauthStates.delete(state);
  if (!entry || entry.expiresAt < Date.now()) {
    return { ok: false, error: "Invalid or expired OAuth state" };
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || "http://localhost:3000/auth/google/callback";
  if (!clientId || !clientSecret) {
    return { ok: false, error: "Google OAuth credentials not configured" };
  }

  const tokenUrl = "https://oauth2.googleapis.com/token";
  if (!isUrlAllowed(tokenUrl).allowed) return { ok: false, error: "SSRF blocked token URL" };

  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(8_000),
    redirect: "manual",
  });
  if (!res.ok) return { ok: false, error: `Google token exchange failed (HTTP ${res.status})` };

  const tokens = (await res.json()) as { access_token?: string; refresh_token?: string; scope?: string };
  if (!tokens.access_token) return { ok: false, error: "Missing access_token in Google response" };

  saveOAuthConnection(db, {
    userId: entry.userId,
    provider: "google_gmail",
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    scopes: tokens.scope || "gmail.readonly calendar.events webmasters.readonly",
  });
  return { ok: true, userId: entry.userId };
}

export async function deleteGoogleCalendarEvent(accessToken: string, eventId: string): Promise<void> {
  if (!accessToken || /^sandbox[_-]/.test(accessToken)) return;
  await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(8_000),
    redirect: "manual",
  }).catch(() => {});
}

export interface GmailHit {
  id: string;
  to?: string;
  from: string;
  subject: string;
  date: string;
  snippet: string;
}

/** Newest messages matching a Gmail search. Null when the token is refused (401), so the caller can refresh it. */
export async function searchGmailMessages(token: string, query: string, limit = 6, signal?: AbortSignal): Promise<GmailHit[] | null> {
  const get = (path: string) => fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: combineSignal(signal), redirect: "manual" });
  const list = await get(`?q=${encodeURIComponent(query || "in:inbox")}&maxResults=${limit}`);
  if (list.status === 401) return null;
  if (!list.ok) throw new Error(`Gmail search failed (${list.status})`);
  const ids = (((await list.json()) as { messages?: Array<{ id?: string }> }).messages ?? []).map((m) => m.id).filter((id): id is string => Boolean(id));
  const hits = await Promise.all(
    ids.map(async (id): Promise<GmailHit | null> => {
      const res = await get(`/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`).catch(() => null);
      if (!res?.ok) return null;
      const m = (await res.json()) as { snippet?: string; payload?: { headers?: Array<{ name: string; value: string }> } };
      const header = (n: string) => sanitiseExternalData(m.payload?.headers?.find((h) => h.name.toLowerCase() === n)?.value ?? "").clean;
      return { id, to: header("to").replace(/<[^>]+>/g, "").replace(/"/g, "").trim().slice(0, 60), from: header("from").replace(/<[^>]+>/g, "").replace(/"/g, "").trim().slice(0, 60), subject: header("subject").slice(0, 120), date: header("date").slice(0, 40), snippet: sanitiseExternalData(m.snippet ?? "").clean.slice(0, 160) };
    })
  );
  return hits.filter((h): h is GmailHit => h !== null);
}
