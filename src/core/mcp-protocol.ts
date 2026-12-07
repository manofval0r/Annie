export interface McpToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const ANNIE_MCP_TOOLS: McpToolDef[] = [
  {
    name: "recall_memory",
    description: "Search Annie's personal memory for the authenticated user.",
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
  {
    name: "autopilot_list",
    description: "List active Autopilot automations and routines for the authenticated user.",
    inputSchema: { type: "object", properties: {} },
  },
];

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: unknown;
}

/**
 * Pure, runtime-agnostic MCP Streamable HTTP JSON-RPC 2.0 dispatcher
 * shared between Node (`mcp-server.ts`) and Cloudflare Workers (`worker.ts`).
 */
export async function dispatchMcpJsonRpc(
  rawBody: unknown,
  callTool: (name: string, args: Record<string, unknown>) => Promise<{ text?: string; errorCode?: number; errorMessage?: string }>,
  tools: McpToolDef[] = ANNIE_MCP_TOOLS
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

  // JSON-RPC 2.0 notification (no id, e.g. notifications/initialized) -> 202 Accepted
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
      body: { jsonrpc: "2.0", id, result: { tools } },
    };
  }

  if (req.method === "tools/call") {
    const params =
      req.params && typeof req.params === "object" && !Array.isArray(req.params)
        ? (req.params as Record<string, unknown>)
        : {};
    const name = typeof params.name === "string" ? params.name : "";
    const args =
      params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments)
        ? (params.arguments as Record<string, unknown>)
        : {};

    try {
      const res = await callTool(name, args);
      if (res.errorCode !== undefined) {
        return {
          status: 200,
          body: { jsonrpc: "2.0", id, error: { code: res.errorCode, message: res.errorMessage || "Tool error" } },
        };
      }
      return {
        status: 200,
        body: { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: res.text ?? "" }] } },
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
