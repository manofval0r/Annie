import { timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { ANNIE_MCP_TOOLS, dispatchMcpJsonRpc } from "../core/mcp-protocol.js";
import { recallMemories } from "../core/memory.js";
import { buildDailyBriefing } from "./briefing.js";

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
 * Exposes read-only personal tools (recall_memory, list_reminders, daily_briefing, autopilot_list).
 */
export async function handleMcpRequest(
  db: DatabaseSync,
  userId: string,
  rawBody: unknown,
  signal?: AbortSignal
): Promise<{ status: number; body: Record<string, unknown> | null }> {
  return dispatchMcpJsonRpc(
    rawBody,
    async (name, args) => {
      if (name === "recall_memory") {
        const query = typeof args.query === "string" ? args.query.trim() : "";
        if (!query) return { errorCode: -32602, errorMessage: "Missing required string parameter: query" };
        const limit = typeof args.limit === "number" ? args.limit : 5;
        const hits = recallMemories(db, userId, query, limit);
        return { text: hits.length ? hits.map((h) => `- ${h.content}`).join("\n") : "No matching memories found." };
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
        return {
          text: rows.length
            ? rows.map((r) => `- ${r.title} (${r.eventAt}) [${r.status}]`).join("\n")
            : "No upcoming reminders scheduled.",
        };
      }

      if (name === "daily_briefing") {
        return { text: await buildDailyBriefing(db, userId, new Date(), signal) };
      }

      if (name === "autopilot_list") {
        const rows = db
          .prepare("SELECT title, kind, status FROM automations WHERE user_id = ? ORDER BY created_at DESC LIMIT 20")
          .all(userId) as Array<{ title: string; kind: string; status: string }>;
        return {
          text: rows.length
            ? rows.map((r) => `- ${r.title} (${r.kind}, ${r.status})`).join("\n")
            : "No active automations configured.",
        };
      }

      return { errorCode: -32601, errorMessage: `Unknown tool: ${name}` };
    },
    ANNIE_MCP_TOOLS
  );
}
