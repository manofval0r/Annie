import { describe, expect, it } from "vitest";
import { dispatchMcpJsonRpc } from "../../src/core/mcp-protocol.js";
import { resolveAiGatewayUrl } from "../../src/llm/provider.js";
import { validateMcpEndpoint } from "../../src/tools/mcp-client.js";

describe("Round 40: AI Gateway & Streamable HTTP MCP", () => {
  it("routes Groq and Gemini through AI_GATEWAY_URL when configured, and falls back directly when unset", () => {
    const prev = process.env.AI_GATEWAY_URL;
    try {
      delete process.env.AI_GATEWAY_URL;
      expect(resolveAiGatewayUrl("groq", "openai/v1/chat/completions")).toBe(
        "https://api.groq.com/openai/v1/chat/completions"
      );
      expect(resolveAiGatewayUrl("google-ai-studio", "v1beta/models/gemini:generateContent")).toBe(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent"
      );

      process.env.AI_GATEWAY_URL = "https://gateway.ai.cloudflare.com/v1/acct-1/annie-gw/";
      expect(resolveAiGatewayUrl("groq", "/openai/v1/chat/completions")).toBe(
        "https://gateway.ai.cloudflare.com/v1/acct-1/annie-gw/groq/openai/v1/chat/completions"
      );
      expect(resolveAiGatewayUrl("google-ai-studio", "v1beta/models/gemini:generateContent")).toBe(
        "https://gateway.ai.cloudflare.com/v1/acct-1/annie-gw/google-ai-studio/v1beta/models/gemini:generateContent"
      );
    } finally {
      if (prev !== undefined) process.env.AI_GATEWAY_URL = prev;
      else delete process.env.AI_GATEWAY_URL;
    }
  });

  it("blocks non-HTTPS and private SSRF targets for remote MCP endpoints", () => {
    expect(validateMcpEndpoint("http://mcp.example.com").ok).toBe(false);
    expect(validateMcpEndpoint("https://127.0.0.1/mcp").ok).toBe(false);
    expect(validateMcpEndpoint("https://mcp.example.com/mcp")).toEqual({
      ok: true,
      url: "https://mcp.example.com/mcp",
    });
  });

  it("handles initialize, tools/list, and tools/call via shared dispatchMcpJsonRpc", async () => {
    const list = await dispatchMcpJsonRpc(
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      async () => ({ text: "" })
    );
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).toContain("autopilot_list");

    const call = await dispatchMcpJsonRpc(
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "autopilot_list", arguments: {} } },
      async (name) => ({ text: `called:${name}` })
    );
    expect(call.status).toBe(200);
    expect(call.body).toEqual({
      jsonrpc: "2.0",
      id: 2,
      result: { content: [{ type: "text", text: "called:autopilot_list" }] },
    });
  });
});
