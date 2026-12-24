/**
 * Connecting an outside service by signing in on its own page (OAuth for MCP servers). Annie registers herself with
 * each service the first time, so nobody pastes a token and the owner sets nothing up.
 */
import { createHash, randomBytes } from "node:crypto";
import { discoverRemoteMcpTools, validateMcpEndpoint } from "../tools/mcp-client.js";
import { decryptSecret, encryptSecret } from "./crypto.js";

type Db = Parameters<typeof import("./plans.js").ensurePlanTables>[0];
type Json = Record<string, unknown>;
const TEN_MINUTES = 600_000;
export const connectCallback = () => (process.env.CONNECT_REDIRECT_URI || "").trim() || "https://anny-bre.pages.dev/auth/connect/callback";

const ready = new WeakSet<Db>();
export async function ensureConnectTables(db: Db): Promise<void> {
  if (ready.has(db)) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS mcp_oauth_clients (server TEXT PRIMARY KEY, client_enc TEXT NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS connect_pending (state TEXT PRIMARY KEY, user_id TEXT NOT NULL, data_enc TEXT NOT NULL, expires_at TEXT NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS connect_asks (user_id TEXT PRIMARY KEY, url TEXT NOT NULL, ask TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS service_asks (user_id TEXT PRIMARY KEY, data_enc TEXT NOT NULL, label TEXT NOT NULL, expires_at TEXT NOT NULL)").run();
  ready.add(db);
}

/** Every address here comes from the outside, so each one is checked before it is used. */
async function getJson(url: string, init: RequestInit = {}): Promise<{ status: number; headers: Headers; body: Json | null } | null> {
  if (!validateMcpEndpoint(url).ok) return null;
  const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000), ...init }).catch(() => null);
  if (!res) return null;
  const text = await res.text().catch(() => "");
  let body: Json | null = null;
  try {
    body = JSON.parse(text.slice(0, 200_000)) as Json;
  } catch {
    // not JSON, as with an error page
  }
  return { status: res.status, headers: res.headers, body };
}

interface Host {
  issuer: string;
  authorize: string;
  token: string;
  register?: string;
  resource: string;
  scope?: string;
}
const str = (v: unknown) => (typeof v === "string" ? v : "");
const wellKnown = (base: URL, name: string) => `${base.origin}/.well-known/${name}${base.pathname === "/" ? "" : base.pathname.replace(/\/$/, "")}`;

/** Where a server wants people to sign in. "open" when it needs no sign-in. */
export async function signInOf(endpoint: string): Promise<Host | "open" | null> {
  const first = await getJson(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "Annie", version: "1.0.0" } } }),
  });
  if (!first) return null;
  if (first.status >= 200 && first.status < 300) return "open";
  const at = new URL(endpoint);
  const told = /resource_metadata="?([^",\s]+)/.exec(first.headers.get("www-authenticate") ?? "")?.[1];
  let about = told ? await getJson(told) : null;
  if (!about?.body?.authorization_servers) about = await getJson(wellKnown(at, "oauth-protected-resource"));
  if (!about?.body?.authorization_servers) about = await getJson(`${at.origin}/.well-known/oauth-protected-resource`);
  const listed = about?.body?.authorization_servers;
  const issuer = Array.isArray(listed) ? str(listed[0]) : at.origin;
  if (!validateMcpEndpoint(issuer).ok) return null;
  const from = new URL(issuer);
  for (const url of [wellKnown(from, "oauth-authorization-server"), `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`, `${at.origin}/.well-known/oauth-authorization-server`]) {
    const m = (await getJson(url))?.body;
    if (!m || !str(m.authorization_endpoint) || !str(m.token_endpoint)) continue;
    // Without S256 a stolen code could be used by someone else.
    if (Array.isArray(m.code_challenge_methods_supported) && !m.code_challenge_methods_supported.includes("S256")) return null;
    if (![m.authorization_endpoint, m.token_endpoint].every((u) => validateMcpEndpoint(str(u)).ok)) return null;
    // A resource on another host would send the token's rights elsewhere.
    const named = str(about?.body?.resource);
    const resource = named && URL.canParse(named) && new URL(named).host === at.host ? named : endpoint;
    const scopes = about?.body?.scopes_supported;
    return { issuer: str(m.issuer) || issuer, authorize: str(m.authorization_endpoint), token: str(m.token_endpoint), register: str(m.registration_endpoint) || undefined, resource, scope: Array.isArray(scopes) && scopes.length ? scopes.join(" ") : undefined };
  }
  return null;
}

interface Client {
  id: string;
  secret?: string;
}
async function clientFor(db: Db, host: Host): Promise<Client | null> {
  const key = `${host.issuer} ${connectCallback()}`;
  const row = await db.prepare("SELECT client_enc FROM mcp_oauth_clients WHERE server = ?").bind(key).first<{ client_enc: string }>();
  if (row) return JSON.parse(decryptSecret(row.client_enc)) as Client;
  if (!host.register) return null;
  const made = await getJson(host.register, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_name: "Annie", client_uri: "https://anny-bre.pages.dev", redirect_uris: [connectCallback()], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", ...(host.scope ? { scope: host.scope } : {}) }),
  });
  const id = str(made?.body?.client_id);
  if (!id) {
    console.warn(`connect: ${new URL(host.issuer).host} refused to register us (${made?.status ?? "no answer"} ${str(made?.body?.error)})`);
    return null;
  }
  const client: Client = { id, secret: str(made?.body?.client_secret) || undefined };
  await db.prepare("INSERT OR REPLACE INTO mcp_oauth_clients (server, client_enc) VALUES (?, ?)").bind(key, encryptSecret(JSON.stringify(client))).run();
  return client;
}

interface Pending {
  name: string;
  endpoint: string;
  verifier: string;
  host: Host;
  client: Client;
}
export type Started = { go: string } | { connected: string } | { problem: "unreachable" | "needs_key" };

export async function startConnect(db: Db, userId: string, service: { name: string; url: string }, now = new Date()): Promise<Started> {
  await ensureConnectTables(db);
  const check = validateMcpEndpoint(service.url);
  if (!check.ok) return { problem: "unreachable" };
  const host = await signInOf(check.url);
  if (!host) return { problem: "unreachable" };
  if (host === "open") return (await saveServer(db, userId, service.name, check.url, null, now)) ? { connected: service.name } : { problem: "unreachable" };
  const client = await clientFor(db, host);
  if (!client) return { problem: "needs_key" };
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const pending: Pending = { name: service.name, endpoint: check.url, verifier, host, client };
  await db.prepare("DELETE FROM connect_pending WHERE expires_at < ?").bind(now.toISOString()).run();
  await db.prepare("INSERT INTO connect_pending (state, user_id, data_enc, expires_at) VALUES (?, ?, ?, ?)").bind(state, userId, encryptSecret(JSON.stringify(pending)), new Date(now.getTime() + TEN_MINUTES).toISOString()).run();
  const go = new URL(host.authorize);
  const q = { response_type: "code", client_id: client.id, redirect_uri: connectCallback(), state, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", resource: host.resource, ...(host.scope ? { scope: host.scope } : {}) };
  for (const [k, v] of Object.entries(q)) go.searchParams.set(k, v);
  return { go: go.toString() };
}

interface Kept {
  access: string;
  refresh?: string;
  until: number;
  token: string;
  client: Client;
  resource: string;
}
async function askTokens(token: string, client: Client, resource: string, fields: Record<string, string>): Promise<Kept | null> {
  const res = await getJson(token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ client_id: client.id, ...(client.secret ? { client_secret: client.secret } : {}), resource, ...fields }),
  });
  const access = str(res?.body?.access_token);
  if (!access) {
    console.warn(`connect: ${new URL(token).host} gave no token (${res?.status ?? "no answer"} ${str(res?.body?.error)})`);
    return null;
  }
  const secs = Number(res?.body?.expires_in);
  return { access, refresh: str(res?.body?.refresh_token) || fields.refresh_token, until: secs > 0 ? Date.now() + secs * 1000 : 0, token, client, resource };
}

async function saveServer(db: Db, userId: string, name: string, endpoint: string, kept: Kept | null, now: Date): Promise<boolean> {
  const found = await discoverRemoteMcpTools(endpoint, kept?.access);
  if (!found.ok) console.warn(`connect: ${new URL(endpoint).host} listed nothing: ${found.error}`);
  if (!found.ok && !kept) return false;
  await db.prepare("DELETE FROM mcp_servers WHERE user_id = ? AND endpoint_url = ?").bind(userId, endpoint).run();
  await db
    .prepare("INSERT INTO mcp_servers (id, user_id, name, endpoint_url, encrypted_bearer, tools_json, last_synced_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(`mcp-${randomBytes(6).toString("hex")}`, userId, name.slice(0, 60), endpoint, kept ? encryptSecret(JSON.stringify(kept)) : null, JSON.stringify(found.ok ? found.tools : []), found.ok ? now.toISOString() : null, now.toISOString())
    .run();
  return true;
}

/** The way back from the service. Works once, and only for the person who started it. */
export async function finishConnect(db: Db, userId: string | null, q: { code?: string; state?: string; iss?: string }, now = new Date()): Promise<string | null> {
  if (!q.code || !q.state || !userId) return null;
  await ensureConnectTables(db);
  const row = await db.prepare("DELETE FROM connect_pending WHERE state = ? AND user_id = ? RETURNING data_enc, expires_at").bind(q.state, userId).first<{ data_enc: string; expires_at: string }>();
  if (!row || row.expires_at < now.toISOString()) return null;
  const p = JSON.parse(decryptSecret(row.data_enc)) as Pending;
  // An answer that names another sign-in service was mixed up, or is an attack.
  if (q.iss && q.iss.replace(/\/$/, "") !== p.host.issuer.replace(/\/$/, "")) return null;
  const kept = await askTokens(p.host.token, p.client, p.host.resource, { grant_type: "authorization_code", code: q.code, redirect_uri: connectCallback(), code_verifier: p.verifier });
  if (!kept || !(await saveServer(db, userId, p.name, p.endpoint, kept, now))) return null;
  await db.prepare("UPDATE connect_asks SET done = 1 WHERE user_id = ? AND url = ?").bind(userId, p.endpoint).run();
  return p.name;
}

/** The token to use now, renewed when it has run out. Undefined for a server that needs none; null when they must sign in again. */
export async function serverToken(db: Db, server: { id: string; encrypted_bearer: string | null }, spent?: string): Promise<string | undefined | null> {
  if (!server.encrypted_bearer) return undefined;
  const saved = decryptSecret(server.encrypted_bearer);
  // One they pasted is the token itself.
  if (!saved.startsWith("{")) return saved;
  const k = JSON.parse(saved) as Kept;
  if (!k.until || k.until > Date.now() + 60_000) return k.access;
  if (!k.refresh) return null;
  const fresh = await askTokens(k.token, k.client, k.resource, { grant_type: "refresh_token", refresh_token: k.refresh });
  if (!fresh) {
    // Another request may have renewed it a moment before: a renewal works once.
    if (spent === k.refresh) return null;
    const row = await db.prepare("SELECT id, encrypted_bearer FROM mcp_servers WHERE id = ?").bind(server.id).first<{ id: string; encrypted_bearer: string | null }>();
    return row ? serverToken(db, row, k.refresh) : null;
  }
  await db.prepare("UPDATE mcp_servers SET encrypted_bearer = ? WHERE id = ?").bind(encryptSecret(JSON.stringify(fresh)), server.id).run();
  return fresh.access;
}

/** What they were asking for when she offered the service, so she can carry on after they sign in. */
export async function keepAsk(db: Db, userId: string, url: string, ask: string, now: Date): Promise<void> {
  await ensureConnectTables(db);
  await db.prepare("INSERT OR REPLACE INTO connect_asks (user_id, url, ask, done, at) VALUES (?, ?, ?, 0, ?)").bind(userId, url, ask.slice(0, 500), now.toISOString()).run();
}
export async function takeConnectAsk(db: Db, userId: string, now = new Date()): Promise<string | null> {
  await ensureConnectTables(db);
  const row = await db.prepare("DELETE FROM connect_asks WHERE user_id = ? AND done = 1 RETURNING ask, at").bind(userId).first<{ ask: string; at: string }>();
  return row && now.getTime() - Date.parse(row.at) < 3600_000 ? row.ask : null;
}
