import { fromWall } from "../core/zone.js";
import { XMLParser } from "fast-xml-parser";
import { isPrivateHost } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";

export interface CaldavEventItem {
  uid: string;
  title: string;
  start: string;
  end?: string;
  location?: string | null;
}

export interface CaldavMultiStatusEntry {
  href: string;
  etag?: string;
  displayName?: string;
  principalHref?: string;
  calendarHomeHref?: string;
  calendarData?: string;
  supportsVevent?: boolean;
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
});

export function validateCaldavUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: "Invalid CalDAV URL" };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "CalDAV URL must use https://" };
  }
  if (isPrivateHost(parsed.hostname)) {
    return { ok: false, error: `Blocked private host: ${parsed.hostname}` };
  }
  return { ok: true, url: parsed.toString() };
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function extractHref(val: unknown): string | undefined {
  if (typeof val === "string") return val.trim();
  if (val && typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if (typeof obj.href === "string") return obj.href.trim();
    if (Array.isArray(obj.href) && typeof obj.href[0] === "string") return obj.href[0].trim();
  }
  return undefined;
}

function unwrapCdata(raw: string): string {
  const s = raw.trim();
  if (s.startsWith("<![CDATA[") && s.endsWith("]]>")) {
    return s.slice(9, -3).trim();
  }
  return s;
}

/**
 * Parses CalDAV 207 Multi-Status XML responses cleanly with namespace-stripped tags.
 */
export function parseCaldavMultiStatus(xmlText: string): CaldavMultiStatusEntry[] {
  try {
    const parsed = xmlParser.parse(xmlText) as { multistatus?: { response?: unknown } };
    const responses = asArray(parsed?.multistatus?.response);
    const out: CaldavMultiStatusEntry[] = [];

    for (const r of responses) {
      if (!r || typeof r !== "object") continue;
      const rec = r as Record<string, unknown>;
      const href = typeof rec.href === "string" ? rec.href.trim() : "";
      const propstats = asArray(rec.propstat);

      const entry: CaldavMultiStatusEntry = { href };
      for (const ps of propstats) {
        if (!ps || typeof ps !== "object") continue;
        const psRec = ps as Record<string, unknown>;
        const status = typeof psRec.status === "string" ? psRec.status : "";
        if (status && !status.includes("200")) continue;
        const prop = (psRec.prop ?? {}) as Record<string, unknown>;

        if (typeof prop.getetag === "string") {
          entry.etag = prop.getetag.replace(/&quot;|"/g, "").trim();
        }
        if (typeof prop.displayname === "string") {
          entry.displayName = sanitiseExternalData(prop.displayname).clean.slice(0, 80);
        }
        const principal = extractHref(prop["current-user-principal"]);
        if (principal) entry.principalHref = principal;
        const homeSet = extractHref(prop["calendar-home-set"]);
        if (homeSet) entry.calendarHomeHref = homeSet;
        if (typeof prop["calendar-data"] === "string") {
          entry.calendarData = unwrapCdata(prop["calendar-data"]);
        }
        const compSet = prop["supported-calendar-component-set"] as { comp?: unknown } | undefined;
        if (compSet?.comp) {
          const comps = asArray(compSet.comp);
          entry.supportsVevent = comps.some((c) => (c as { "@_name"?: string })?.["@_name"] === "VEVENT");
        }
      }
      if (href) out.push(entry);
    }
    return out;
  } catch {
    return [];
  }
}

export function formatIcsUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  return d.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
}

function parseIcsDateToIso(raw: string, tz = ""): string | null {
  const val = raw.trim();
  const m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
  }
  const [, y, mo, da, hh = "09", mm = "00", ss = "00", z] = m;
  const iso = `${y}-${mo}-${da}T${hh}:${mm}:${ss}Z`;
  if (z || !tz || !m[4]) return iso;
  // "DTSTART;TZID=Africa/Lagos:…" is the clock on the wall there. Apple and Google use names Intl knows; Outlook may not.
  try {
    return fromWall(new Date(iso), tz).toISOString().replace(".000Z", "Z");
  } catch {
    return iso;
  }
}

export function parseIcsEvents(icsText: string): CaldavEventItem[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  const events: CaldavEventItem[] = [];

  for (const blk of blocks) {
    const body = blk.split("END:VEVENT")[0] || "";
    const getProp = (name: string): string => {
      const re = new RegExp(`^${name}(?:;[^:]*)?:(.*)$`, "im");
      return body.match(re)?.[1]?.trim() || "";
    };
    const zoneOf = (name: string) => body.match(new RegExp(`^${name};(?:[^:]*;)?TZID="?([^:;"]+)`, "im"))?.[1]?.trim();
    const uid = getProp("UID") || `caldav-${events.length + 1}`;
    const title = sanitiseExternalData(getProp("SUMMARY") || "Untitled Event").clean.slice(0, 120);
    const dtStart = parseIcsDateToIso(getProp("DTSTART"), zoneOf("DTSTART"));
    if (!dtStart) continue;
    const dtEnd = parseIcsDateToIso(getProp("DTEND"), zoneOf("DTEND")) ?? undefined;
    const loc = getProp("LOCATION");
    events.push({
      uid,
      title,
      start: dtStart,
      end: dtEnd,
      location: loc ? sanitiseExternalData(loc).clean.slice(0, 100) : null,
    });
  }
  return events;
}

export function buildCaldavEventIcs(ev: {
  uid: string;
  title: string;
  startIso: string;
  endIso?: string;
  location?: string | null;
}): string {
  const endIso = ev.endIso || new Date(Date.parse(ev.startIso) + 3600_000).toISOString();
  const esc = (s: string) => s.replace(/[\r\n]+/g, " ").replace(/([,;\\])/g, "\\$1");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Annie//Life Admin CalDAV//EN",
    "BEGIN:VEVENT",
    `UID:${esc(ev.uid)}`,
    `DTSTAMP:${formatIcsUtc(new Date().toISOString())}`,
    `DTSTART:${formatIcsUtc(ev.startIso)}`,
    `DTEND:${formatIcsUtc(endIso)}`,
    `SUMMARY:${esc(ev.title.slice(0, 140))}`,
  ];
  if (ev.location) lines.push(`LOCATION:${esc(ev.location.slice(0, 120))}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

function basicAuthHeader(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `Basic ${btoa(bin)}`;
}

function resolveHref(baseUrl: string, href: string): string {
  return new URL(href, baseUrl).toString();
}

export async function discoverCaldavCalendar(
  serverUrl: string,
  username: string,
  appPassword: string
): Promise<{ ok: true; calendarUrl: string; displayName: string } | { ok: false; error: string }> {
  const check = validateCaldavUrl(serverUrl);
  if (!check.ok) return check;
  const auth = basicAuthHeader(username, appPassword);

  const propfind = async (url: string, depth: "0" | "1", xml: string) => {
    const uCheck = validateCaldavUrl(url);
    if (!uCheck.ok) throw new Error(uCheck.error);
    const res = await fetch(uCheck.url, {
      method: "PROPFIND",
      headers: {
        Authorization: auth,
        Depth: depth,
        "Content-Type": "application/xml; charset=utf-8",
      },
      body: xml,
      signal: AbortSignal.timeout(10_000),
      redirect: "follow",
    });
    if (res.status === 401 || res.status === 403) throw new Error("Invalid Apple ID / App-Specific Password");
    if (!res.ok && res.status !== 207) throw new Error(`CalDAV PROPFIND returned HTTP ${res.status}`);
    return { finalUrl: res.url || uCheck.url, entries: parseCaldavMultiStatus(await res.text()) };
  };

  try {
    const root = await propfind(
      check.url,
      "0",
      `<?xml version="1.0" encoding="utf-8" ?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:current-user-principal/><c:calendar-home-set/></d:prop></d:propfind>`
    );
    let homeHref = root.entries.find((e) => e.calendarHomeHref)?.calendarHomeHref;
    let baseForResolve = root.finalUrl;

    if (!homeHref) {
      const principalHref = root.entries.find((e) => e.principalHref)?.principalHref;
      if (!principalHref) return { ok: false, error: "Could not discover CalDAV user principal" };
      const principalRes = await propfind(
        resolveHref(baseForResolve, principalHref),
        "0",
        `<?xml version="1.0" encoding="utf-8" ?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>`
      );
      homeHref = principalRes.entries.find((e) => e.calendarHomeHref)?.calendarHomeHref;
      baseForResolve = principalRes.finalUrl;
    }
    if (!homeHref) return { ok: false, error: "Could not discover CalDAV calendar-home-set" };

    const homeUrl = resolveHref(baseForResolve, homeHref);
    const cols = await propfind(
      homeUrl,
      "1",
      `<?xml version="1.0" encoding="utf-8" ?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:displayname/><c:supported-calendar-component-set/></d:prop></d:propfind>`
    );
    const chosen =
      cols.entries.find((e) => e.supportsVevent && e.href !== new URL(homeUrl).pathname) ||
      cols.entries.find((e) => e.supportsVevent);
    if (!chosen) return { ok: false, error: "No VEVENT calendar collection found on CalDAV server" };

    return {
      ok: true,
      calendarUrl: resolveHref(cols.finalUrl, chosen.href),
      displayName: chosen.displayName || "iCloud Calendar",
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function fetchCaldavEvents(
  calendarUrl: string,
  username: string,
  appPassword: string,
  startIso: string,
  endIso: string
): Promise<CaldavEventItem[]> {
  const check = validateCaldavUrl(calendarUrl);
  if (!check.ok) return [];
  const body = `<?xml version="1.0" encoding="utf-8" ?>
<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop><d:getetag/><c:calendar-data/></d:prop>
  <c:filter>
    <c:comp-filter name="VCALENDAR">
      <c:comp-filter name="VEVENT">
        <c:time-range start="${formatIcsUtc(startIso)}" end="${formatIcsUtc(endIso)}"/>
      </c:comp-filter>
    </c:comp-filter>
  </c:filter>
</c:calendar-query>`;
  try {
    const res = await fetch(check.url, {
      method: "REPORT",
      headers: {
        Authorization: basicAuthHeader(username, appPassword),
        Depth: "1",
        "Content-Type": "application/xml; charset=utf-8",
      },
      body,
      signal: AbortSignal.timeout(10_000),
      redirect: "follow",
    });
    if (!res.ok && res.status !== 207) return [];
    const entries = parseCaldavMultiStatus(await res.text());
    const out: CaldavEventItem[] = [];
    for (const e of entries) {
      if (e.calendarData) out.push(...parseIcsEvents(e.calendarData));
    }
    return out;
  } catch {
    return [];
  }
}

export async function createCaldavEvent(
  calendarUrl: string,
  username: string,
  appPassword: string,
  ev: { uid: string; title: string; startIso: string; location?: string | null }
): Promise<{ created: boolean; error?: string }> {
  const base = calendarUrl.replace(/\/+$/, "");
  const eventUrl = `${base}/${encodeURIComponent(ev.uid)}.ics`;
  const check = validateCaldavUrl(eventUrl);
  if (!check.ok) return { created: false, error: check.error };
  try {
    const res = await fetch(check.url, {
      method: "PUT",
      headers: {
        Authorization: basicAuthHeader(username, appPassword),
        "Content-Type": "text/calendar; charset=utf-8",
        "If-None-Match": "*",
      },
      body: buildCaldavEventIcs(ev),
      signal: AbortSignal.timeout(8_000),
      redirect: "follow",
    });
    return res.ok || res.status === 201 || res.status === 204
      ? { created: true }
      : { created: false, error: `HTTP ${res.status}` };
  } catch (err) {
    return { created: false, error: err instanceof Error ? err.message : String(err) };
  }
}
