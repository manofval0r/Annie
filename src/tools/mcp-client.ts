import { isPrivateHost } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";

export interface RemoteMcpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export function validateMcpEndpoint(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid URL format" };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Remote MCP server URL must start with https://" };
  }
  if (isPrivateHost(parsed.hostname)) {
    return { ok: false, error: `Blocked private/loopback host: ${parsed.hostname}` };
  }
  return { ok: true, url: parsed.toString() };
}

function parseJsonOrSse(contentType: string, rawText: string): Record<string, unknown> | null {
  if (contentType.includes("text/event-stream")) {
    const lines = rawText.split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i].trim();
      if (line.startsWith("data:")) {
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          return JSON.parse(payload) as Record<string, unknown>;
        } catch {
          continue;
        }
      }
    }
    return null;
  }
  try {
    return JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Executes a single JSON-RPC 2.0 request against a remote Streamable HTTP MCP server.
 */
export async function callRemoteMcp(
  endpointUrl: string,
  method: string,
  params: Record<string, unknown> = {},
  bearerToken?: string,
  signal?: AbortSignal
): Promise<{ ok: true; result: unknown } | { ok: false; error: string }> {
  const check = validateMcpEndpoint(endpointUrl);
  if (!check.ok) return { ok: false, error: check.error };

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;

  const timeoutSignal = AbortSignal.timeout(10_000);
  const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

  try {
    const res = await fetch(check.url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: `mcp-${Date.now()}`,
        method,
        params,
      }),
      signal: combined,
      redirect: "manual",
    });
    if (!res.ok) return { ok: false, error: `MCP server returned HTTP ${res.status}` };
    const text = await res.text();
    const parsed = parseJsonOrSse(res.headers.get("content-type") || "", text);
    if (!parsed) return { ok: false, error: "Invalid JSON-RPC response from MCP server" };
    if (parsed.error && typeof parsed.error === "object") {
      const msg = (parsed.error as { message?: string }).message || "Remote MCP error";
      return { ok: false, error: sanitiseExternalData(msg).clean.slice(0, 160) };
    }
    return { ok: true, result: parsed.result };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Performs Streamable HTTP `initialize` + `tools/list` discovery against a remote MCP server.
 */
export async function discoverRemoteMcpTools(
  endpointUrl: string,
  bearerToken?: string,
  signal?: AbortSignal
): Promise<{ ok: true; tools: RemoteMcpTool[]; serverName?: string } | { ok: false; error: string }> {
  const initRes = await callRemoteMcp(
    endpointUrl,
    "initialize",
    {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "annie-mcp-client", version: "1.0.0" },
    },
    bearerToken,
    signal
  );
  if (!initRes.ok) return initRes;

  const serverName =
    initRes.result && typeof initRes.result === "object"
      ? sanitiseExternalData(
          String((initRes.result as { serverInfo?: { name?: string } }).serverInfo?.name || "")
        ).clean.slice(0, 60) || undefined
      : undefined;

  const listRes = await callRemoteMcp(endpointUrl, "tools/list", {}, bearerToken, signal);
  if (!listRes.ok) return listRes;

  const rawTools =
    listRes.result && typeof listRes.result === "object"
      ? (listRes.result as { tools?: unknown[] }).tools
      : undefined;
  const tools: RemoteMcpTool[] = Array.isArray(rawTools)
    ? rawTools
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === "object" && typeof (t as { name?: unknown }).name === "string"))
        .slice(0, 40)
        .map((t) => ({
          name: sanitiseExternalData(String(t.name)).clean.slice(0, 80),
          description: typeof t.description === "string" ? sanitiseExternalData(t.description).clean.slice(0, 200) : undefined,
          inputSchema: t.inputSchema && typeof t.inputSchema === "object" ? (t.inputSchema as Record<string, unknown>) : undefined,
        }))
    : [];

  return { ok: true, tools, serverName };
}
