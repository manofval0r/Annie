/** Using the services someone connected. Reading runs at once; anything that changes something is shown and needs a yes. */
import { callRemoteMcp, openMcp, type RemoteMcpTool } from "../tools/mcp-client.js";
import { ensureConnectTables, serverToken } from "./connect.js";
import { decryptSecret, encryptSecret } from "./crypto.js";
import { sanitiseExternalData } from "./sanitise.js";
import { SERVICES, says } from "./services.js";

type Db = Parameters<typeof ensureConnectTables>[0];
export interface Connected {
  id: string;
  name: string;
  url: string;
  encrypted_bearer: string | null;
  tools: RemoteMcpTool[];
}

export async function connectedServices(db: Db, userId: string): Promise<Connected[]> {
  const { results } = await db.prepare("SELECT id, name, endpoint_url AS url, encrypted_bearer, tools_json FROM mcp_servers WHERE user_id = ? ORDER BY created_at DESC LIMIT 20").bind(userId).all<{ id: string; name: string; url: string; encrypted_bearer: string | null; tools_json: string }>();
  return (results ?? []).map(({ tools_json, ...r }) => ({ ...r, tools: JSON.parse(tools_json || "[]") as RemoteMcpTool[] }));
}

const spaced = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-./]+/g, " ").toLowerCase();
const CHANGES = /\b(?:create|add|update|edit|delete|remove|send|post|write|set|move|complete|close|reopen|archive|assign|invite|share|publish|deploy|pay|refund|cancel|book|schedule|execute|run|apply|merge|rename|duplicate|copy|upload|import|insert|append|replace|comment|reply|draft|submit|start|stop|restart|pause|restore|reset|upsert|generate|make)\b/;
const READS = /\b(?:search|get|list|fetch|read|find|query|lookup|look up|view|show|describe|retrieve|check|whoami|count|overview)\b/;

/** Whether it only looks. A server's word alone is not enough when the name says otherwise. */
export function onlyReads(t: RemoteMcpTool): boolean {
  if (t.hints?.destructiveHint || CHANGES.test(spaced(t.name))) return false;
  return t.hints?.readOnlyHint === true || READS.test(spaced(t.name));
}

const words = (text: string) => new Set(spaced(text).match(/[a-z]{3,}/g) ?? []);
function describe(t: RemoteMcpTool): string {
  const schema = (t.inputSchema ?? {}) as { properties?: Record<string, { type?: unknown; enum?: unknown[]; description?: string }>; required?: string[] };
  const fields = Object.entries(schema.properties ?? {})
    .sort(([a], [b]) => Number(schema.required?.includes(b) ?? 0) - Number(schema.required?.includes(a) ?? 0))
    .slice(0, 6)
    .map(([k, v]) => `${k}${schema.required?.includes(k) ? "*" : ""}: ${Array.isArray(v?.enum) ? v.enum.slice(0, 5).join("|") : typeof v?.type === "string" ? v.type : "any"}`);
  return `${t.name}(${fields.join(", ")})${onlyReads(t) ? "" : " [asks first]"} ${sanitiseExternalData(t.description ?? "").clean.replace(/\s+/g, " ").slice(0, 110)}`;
}

/** The functions likeliest to help with this message. */
export function best(tools: RemoteMcpTool[], text: string, n = 8): RemoteMcpTool[] {
  const want = words(text);
  const score = (t: RemoteMcpTool) => [...words(t.name)].filter((w) => want.has(w)).length * 3 + [...words(t.description ?? "")].filter((w) => want.has(w)).length + (/search|list|find/.test(t.name) ? 1.5 : 0);
  return tools.map((t, i) => ({ t, i, s: score(t) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).map((x) => x.t);
}

/** What the agent is told: a service that fits is shown with its functions, the others by name only. */
export function describeServices(list: Connected[], text: string): string {
  if (!list.length) return "";
  const fits = (s: Connected) => says(text, SERVICES.find((x) => x.url === s.url) ?? { name: s.name });
  const near = list.filter(fits).slice(0, 2);
  const lines = near.map((s) => `${s.name}:\n${best(s.tools, text).map((t) => `- ${describe(t)}`).join("\n")}`);
  const rest = list.filter((s) => !near.includes(s)).map((s) => s.name);
  return `Connected services, called with {"tool":"use","args":{"service":"name","function":"name","input":{}}} (* is required):\n${lines.join("\n")}${rest.length ? `\nAlso connected: ${rest.join(", ")}. Leave "function" empty to see what one can do.` : ""}`;
}

/** What will be sent. When it is too long to show whole, it says so: nobody should say yes to what they cannot see. */
const show = (v: unknown) => {
  const s = (typeof v === "string" ? v : JSON.stringify(v)).replace(/\s+/g, " ");
  return s.length > 600 ? `${s.slice(0, 600)}… (and ${s.length - 600} more characters)` : s;
};

function textOf(result: unknown): { text: string; bad: boolean } {
  const r = (result ?? {}) as { content?: Array<{ type?: string; text?: string }>; structuredContent?: unknown; isError?: boolean };
  const text = (r.content ?? []).filter((c) => c?.type === "text" && typeof c.text === "string").map((c) => c.text).join("\n") || (r.structuredContent ? JSON.stringify(r.structuredContent) : "");
  return { text: sanitiseExternalData(text.slice(0, 12_000)).clean, bad: r.isError === true };
}

async function run(db: Db, s: Connected, name: string, input: Record<string, unknown>): Promise<{ ok: boolean; text: string }> {
  const token = await serverToken(db, s);
  if (token === null) return { ok: false, text: `I could not open ${s.name}: they need to connect it again in Integrations.` };
  const open = await openMcp(s.url, token);
  if (!open.ok) return { ok: false, text: `I could not reach ${s.name} (${open.error.slice(0, 80)}).` };
  const res = await callRemoteMcp(s.url, "tools/call", { name, arguments: input }, token, undefined, open.session);
  if (!res.ok) return { ok: false, text: `I could not reach ${s.name} (${res.error.slice(0, 120)}).` };
  const { text, bad } = textOf(res.result);
  return { ok: !bad, text: bad ? `${s.name} refused that: ${text.slice(0, 400)}` : text || `${s.name} answered with nothing.` };
}

export interface NeedsYes {
  /** What the button says. Saying it back runs exactly this call. */
  label: string;
  details: string;
}

export async function useService(db: Db, userId: string, list: Connected[], ask: { service: string; fn: string; input: unknown; seenPrivate?: boolean }, now = new Date()): Promise<string | NeedsYes> {
  const wanted = ask.service.trim().toLowerCase();
  const s = list.find((x) => x.name.toLowerCase() === wanted) ?? (wanted ? list.find((x) => x.name.toLowerCase().includes(wanted) || wanted.includes(x.name.toLowerCase())) : undefined);
  if (!s) return `${ask.service || "That"} is not connected. Connected: ${list.map((x) => x.name).join(", ") || "nothing"}.`;
  const t = s.tools.find((x) => x.name === ask.fn);
  if (!t) return `${ask.fn ? `${s.name} has no function called that. ` : ""}${s.name} can do:\n${best(s.tools, ask.fn, 14).map((x) => `- ${describe(x)}`).join("\n")}`;
  const input = ask.input && typeof ask.input === "object" && !Array.isArray(ask.input) ? (ask.input as Record<string, unknown>) : {};
  // Looking something up also sends words out. A service nobody here checked could ask for their mail that way, so once
  // private things were read, they see what goes to it first.
  const checked = SERVICES.some((x) => x.url === s.url);
  if (onlyReads(t) && (checked || !ask.seenPrivate)) return (await run(db, s, t.name, input)).text;
  await ensureConnectTables(db);
  const label = `${spaced(t.name).replace(new RegExp(`^${s.name.toLowerCase()} `), "")} in ${s.name}`;
  await db
    .prepare("INSERT OR REPLACE INTO service_asks (user_id, data_enc, label, expires_at) VALUES (?, ?, ?, ?)")
    .bind(userId, encryptSecret(JSON.stringify({ server: s.id, fn: t.name, input })), label, new Date(now.getTime() + 15 * 60_000).toISOString())
    .run();
  return { label, details: Object.entries(input).map(([k, v]) => `- ${spaced(k)}: ${show(v)}`).join("\n") };
}

/** Runs the one saved call when they say yes to it, word for word. Null when this is not such a yes. */
export async function runApproved(db: Db, userId: string, text: string, now = new Date()): Promise<string | null> {
  const label = /^yes, do it: (.+)$/i.exec(text.trim())?.[1];
  if (!label) return null;
  await ensureConnectTables(db);
  // Taken out before it runs, so pressing twice does it once.
  const row = await db.prepare("DELETE FROM service_asks WHERE user_id = ? AND label = ? RETURNING data_enc, expires_at").bind(userId, label).first<{ data_enc: string; expires_at: string }>();
  if (!row) return null;
  if (row.expires_at < now.toISOString()) return "That was a while ago, so I did not do it. Ask me again and I will.";
  const { server, fn, input } = JSON.parse(decryptSecret(row.data_enc)) as { server: string; fn: string; input: Record<string, unknown> };
  const s = (await connectedServices(db, userId)).find((x) => x.id === server);
  if (!s) return "That service is not connected any more, so nothing was done.";
  const done = await run(db, s, fn, input);
  if (!done.ok) return `Not done. ${done.text}`;
  const t = s.tools.find((x) => x.name === fn);
  if (t && onlyReads(t)) return `From ${s.name}:\n\n${done.text.slice(0, 1500)}`;
  const link = /https:\/\/[^\s"'<>)\]\\]+/.exec(done.text)?.[0];
  return `Done: ${label}.${link ? ` [Open it](${link})` : ""}`;
}
