import { timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { recallMemories } from "../core/memory.js";
import { buildDailyBriefing } from "./briefing.js";

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: unknown;
}

const MCP_TOOLS = [
  {
    name: "recall_memory",
    description: "Search Annie's SQLite FTS5 personal memory for the authenticated user.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" }, limit: { type: "number" } },
      required: ["query"],
    },
  },
  {
    name: "list_reminders",
    description: "List upcoming scheduled reminders for the authenticated user.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "daily_briefing",
    description: "Generate Annie's Morning Daily Briefing (weather, UV/AQI, reminders, holidays, notes).",
    inputSchema: { type: "object", properties: {} },
  },
];

export function verifyMcpBearer(authHeader: string | undefined): boolean {
  const expected = (process.env.ANNIE_MCP_TOKEN || "").trim();
  if (!expected || !authHeader?.startsWith("Bearer ")) return false;
  const provided = authHeader.slice("Bearer ".length).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Lightweight, zero-dependency MCP Streamable HTTP JSON-RPC 2.0 handler.
 * Exposes read-only personal tools (recall_memory, list_reminders, daily_briefing).
 */
export async function handleMcpRequest(
  db: DatabaseSync,
  userId: string,
  rawBody: unknown,
  signal?: AbortSignal
): Promise<{ status: number; body: Record<string, unknown> | null }> {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return {
      status: 400,
      body: { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" } },
    };
  }
  const req = rawBody as JsonRpcRequest;
  const hasId = "id" in req;
  const id = req.id ?? null;

  if (req.jsonrpc !== "2.0" || typeof req.method !== "string") {
    return {
      status: 400,
      body: { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" } },
    };
  }

  // JSON-RPC 2.0 notification (no id, e.g. notifications/initialized) -> 202 Accepted, empty body
  if (!hasId) {
    return { status: 202, body: null };
  }

  if (req.method === "initialize") {
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "annie-personal-agent", version: "1.0.0" },
        },
      },
    };
  }

  if (req.method === "tools/list") {
    return {
      status: 200,
      body: { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } },
    };
  }

  if (req.method === "tools/call") {
    const params = req.params && typeof req.params === "object" && !Array.isArray(req.params)
      ? (req.params as Record<string, unknown>)
      : {};
    const name = typeof params.name === "string" ? params.name : "";
    const args = params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments)
      ? (params.arguments as Record<string, unknown>)
      : {};

    try {
      if (name === "recall_memory") {
        const query = typeof args.query === "string" ? args.query.trim() : "";
        if (!query) {
          return {
            status: 200,
            body: { jsonrpc: "2.0", id, error: { code: -32602, message: "Missing required string parameter: query" } },
          };
        }
        const limit = typeof args.limit === "number" ? args.limit : 5;
        const hits = recallMemories(db, userId, query, limit);
        const text = hits.length ? hits.map((h) => `- ${h.content}`).join("\n") : "No matching memories found.";
        return {
          status: 200,
          body: { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }] } },
        };
      }

      if (name === "list_reminders") {
        const rows = db
          .prepare(
            `SELECT id, title, event_at as eventAt, status
             FROM reminders
             WHERE user_id = ? AND status = 'scheduled' AND event_at >= ?
             ORDER BY event_at ASC LIMIT 20`
          )
          .all(userId, new Date().toISOString()) as Array<{
          id: string;
          title: string;
          eventAt: string;
          status: string;
        }>;
        const text = rows.length
          ? rows.map((r) => `- ${r.title} (${r.eventAt}) [${r.status}]`).join("\n")
          : "No upcoming reminders scheduled.";
        return {
          status: 200,
          body: { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }] } },
        };
      }

      if (name === "daily_briefing") {
        const text = await buildDailyBriefing(db, userId, new Date(), signal);
        return {
          status: 200,
          body: { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }] } },
        };
      }

      return {
        status: 200,
        body: { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } },
      };
    } catch (err) {
      return {
        status: 200,
        body: {
          jsonrpc: "2.0",
          id,
          error: { code: -32603, message: `Internal error: ${err instanceof Error ? err.message : String(err)}` },
        },
      };
    }
  }

  return {
    status: 200,
    body: { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${req.method}` } },
  };
}
