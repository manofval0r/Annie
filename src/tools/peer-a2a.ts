import { validateBrowseUrl } from "./browser.js";

export interface TimeWindow {
  start: string;
  end: string;
}

export type ConsentStatus = "pending" | "approved" | "declined";
export type ProposalState = "negotiating" | "waiting_for_authorization" | "confirmed" | "declined";

export interface PeerProposalState {
  hostStatus: ConsentStatus;
  guestStatus: ConsentStatus;
  state: ProposalState;
}

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Computes HMAC-SHA256 hex signature using Web Crypto (Workers + Node native).
 */
export async function signPeerRequest(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return toHex(sig);
}

export async function verifyPeerSignature(secret: string, body: string, signatureHex: string): Promise<boolean> {
  if (!secret || !signatureHex || !/^[a-f0-9]{64}$/i.test(signatureHex.trim())) return false;
  const expected = await signPeerRequest(secret, body);
  return timingSafeHexEqual(expected, signatureHex.trim().toLowerCase());
}

export function generatePeerHandle(userId: string): string {
  const clean = userId.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 10) || "annie";
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${clean}-${suffix}`;
}

export function generatePeerSecret(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function validatePeerEndpoint(rawUrl: string): { ok: true; url: string } | { ok: false; reason: string } {
  const check = validateBrowseUrl(rawUrl);
  if (!check.ok) return { ok: false, reason: check.reason };
  return { ok: true, url: check.url.toString() };
}

/**
 * Privacy-preserving availability extractor: converts raw busy blocks (which may contain
 * private titles/notes) into sanitized FREE windows ONLY ({ start, end }), discarding
 * every other field.
 */
export function computeFreeWindows(
  busyBlocks: ReadonlyArray<TimeWindow>,
  rangeStartIso: string,
  rangeEndIso: string,
  minDurationMinutes = 90
): TimeWindow[] {
  const startMs = Date.parse(rangeStartIso);
  const endMs = Date.parse(rangeEndIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return [];

  const minMs = Math.max(15, minDurationMinutes) * 60_000;
  const normalizedBusy = busyBlocks
    .map((b) => ({ s: Date.parse(b.start), e: Date.parse(b.end) }))
    .filter((b) => Number.isFinite(b.s) && Number.isFinite(b.e) && b.e > b.s)
    .map((b) => ({ s: Math.max(startMs, b.s), e: Math.min(endMs, b.e) }))
    .filter((b) => b.e > b.s)
    .sort((a, b) => a.s - b.s);

  const merged: Array<{ s: number; e: number }> = [];
  for (const b of normalizedBusy) {
    const prev = merged[merged.length - 1];
    if (prev && b.s <= prev.e) {
      prev.e = Math.max(prev.e, b.e);
    } else {
      merged.push({ ...b });
    }
  }

  const free: TimeWindow[] = [];
  let cursor = startMs;
  for (const b of merged) {
    if (b.s - cursor >= minMs) {
      free.push({ start: new Date(cursor).toISOString(), end: new Date(b.s).toISOString() });
    }
    cursor = Math.max(cursor, b.e);
  }
  if (endMs - cursor >= minMs) {
    free.push({ start: new Date(cursor).toISOString(), end: new Date(endMs).toISOString() });
  }
  return free;
}

/**
 * Intersects Host free windows and Guest free windows to find the earliest mutual slot.
 */
export function findMutualSlot(
  hostFree: TimeWindow[],
  guestFree: TimeWindow[],
  durationMinutes = 120
): TimeWindow | null {
  const durMs = Math.max(15, durationMinutes) * 60_000;
  const hSorted = [...hostFree].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const gSorted = [...guestFree].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  for (const h of hSorted) {
    const hs = Date.parse(h.start);
    const he = Date.parse(h.end);
    for (const g of gSorted) {
      const gs = Date.parse(g.start);
      const ge = Date.parse(g.end);
      const overlapStart = Math.max(hs, gs);
      const overlapEnd = Math.min(he, ge);
      if (overlapEnd - overlapStart >= durMs) {
        return {
          start: new Date(overlapStart).toISOString(),
          end: new Date(overlapStart + durMs).toISOString(),
        };
      }
    }
  }
  return null;
}

/**
 * Dual-consent A2A v1.0 state machine:
 * - Either party declines -> immediately "declined"
 * - Only one party approved -> remains "waiting_for_authorization"
 * - Both host and guest approved -> transitions to "confirmed"
 */
export function transitionProposalConsent(
  current: PeerProposalState,
  actor: "host" | "guest",
  decision: "approved" | "declined"
): PeerProposalState {
  if (current.state === "declined" || current.state === "confirmed") return current;
  const nextHost = actor === "host" ? decision : current.hostStatus;
  const nextGuest = actor === "guest" ? decision : current.guestStatus;
  if (nextHost === "declined" || nextGuest === "declined") {
    return { hostStatus: nextHost, guestStatus: nextGuest, state: "declined" };
  }
  if (nextHost === "approved" && nextGuest === "approved") {
    return { hostStatus: nextHost, guestStatus: nextGuest, state: "confirmed" };
  }
  return { hostStatus: nextHost, guestStatus: nextGuest, state: "waiting_for_authorization" };
}

export interface PeerInvitePayload {
  friendName: string;
  peerHandle: string;
  peerEndpoint: string;
  sharedSecret: string;
}

/**
 * Builds a 1-tap shareable / QR-scannable invite URL that redirects to Annie
 * and auto-connects the friend's Annie.
 */
export function buildPeerInviteUrl(
  appOrigin: string,
  params: { handle: string; endpoint: string; secret: string; name?: string }
): string {
  const base = appOrigin.replace(/\/+$/, "");
  const q = new URLSearchParams({
    pair_h: params.handle,
    pair_e: params.endpoint,
    pair_s: params.secret,
    ...(params.name ? { pair_n: params.name.slice(0, 40) } : {}),
  });
  return `${base}/?${q.toString()}`;
}

/**
 * Parses and SSRF-validates a scanned QR or clicked Peer Invite URL.
 */
export function parsePeerInviteUrl(rawUrl: string): PeerInvitePayload | null {
  try {
    const u = new URL(rawUrl.trim());
    const peerHandle = (u.searchParams.get("pair_h") || "").trim().slice(0, 40);
    const rawEndpoint = (u.searchParams.get("pair_e") || "").trim();
    const sharedSecret = (u.searchParams.get("pair_s") || "").trim().slice(0, 128);
    const friendName = (u.searchParams.get("pair_n") || peerHandle || "Friend").trim().slice(0, 60);
    if (!peerHandle || !rawEndpoint || !sharedSecret) return null;
    const ep = validatePeerEndpoint(rawEndpoint);
    if (!ep.ok) return null;
    return { friendName, peerHandle, peerEndpoint: ep.url, sharedSecret };
  } catch {
    return null;
  }
}
