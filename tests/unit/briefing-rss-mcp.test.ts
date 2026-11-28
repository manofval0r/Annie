import { describe, it, expect, vi, afterEach } from "vitest";
import { createApp } from "../../src/app.js";
import { rememberNote } from "../../src/core/memory.js";
import { createDb } from "../../src/db/client.js";
import { buildDailyBriefing } from "../../src/tools/briefing.js";
import { fetchRssSummary } from "../../src/tools/rss.js";

describe("Round 13: Daily Briefing, RSS Monitor & Annie MCP Server", () => {
  const prevToken = process.env.ANNIE_MCP_TOKEN;
  afterEach(() => {
    vi.restoreAllMocks();
    if (prevToken === undefined) delete process.env.ANNIE_MCP_TOKEN;
    else process.env.ANNIE_MCP_TOKEN = prevToken;
  });

  it("generates a Morning Daily Briefing with weather, reminders, holidays, and notes", async () => {
    const db = createDb(":memory:");
    const now = new Date("2026-11-28T08:00:00Z");
    rememberNote(db, "u1", "Bring lab coat to Tuesday class");
    db.prepare(
      `INSERT INTO reminders (id, user_id, run_id, title, location_label, event_at, notify_at, channel, sender_id, status)
       VALUES ('rem-b1', 'u1', 'r-1', 'Chemistry Lab', 'school', '2026-11-29T10:00:00Z', '2026-11-29T09:30:00Z', 'web', 'u1', 'scheduled')`
    ).run();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("forecast")) {
          return { ok: true, json: async () => ({ current: { temperature_2m: 18, precipitation_probability: 10 } }) };
        }
        if (url.includes("air-quality")) {
          return { ok: true, json: async () => ({ current: { uv_index: 6.5, european_aqi: 20 } }) };
        }
        return { ok: true, json: async () => [{ date: "2026-12-01", name: "Restoration of Independence" }] };
      })
    );

    const brief = await buildDailyBriefing(db, "u1", now);
    expect(brief).toContain("18°C");
    expect(brief).toContain("High UV");
    expect(brief).toContain("Chemistry Lab");
    expect(brief).toContain("Restoration of Independence");
    expect(brief).toContain("Bring lab coat");
    db.close();
  });

  it("parses HTTPS RSS 2.0 feeds and blocks HTTP or private SSRF hosts", async () => {
    const blockedHttp = await fetchRssSummary("http://example.com/feed.xml");
    expect(blockedHttp.items.length).toBe(0);
    expect(blockedHttp.summary).toContain("https://");

    const blockedPrivate = await fetchRssSummary("https://127.0.0.1/feed.xml");
    expect(blockedPrivate.items.length).toBe(0);
    expect(blockedPrivate.summary).toContain("Blocked private host");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => `<?xml version="1.0"?>
          <rss version="2.0"><channel>
            <title>Campus Notices</title>
            <item><title>Library open late Friday</title><link>https://campus.example/1</link></item>
          </channel></rss>`,
      })
    );

    const ok = await fetchRssSummary("https://campus.example/rss.xml");
    expect(ok.items.length).toBe(1);
    expect(ok.items[0].title).toBe("Library open late Friday");
    expect(ok.summary).toContain("Campus Notices");
  });

  it("exposes fail-closed Streamable HTTP MCP endpoint (/mcp) for recall_memory and tools/list", async () => {
    const db = createDb(":memory:");
    const app = createApp(db);

    // Fails closed without ANNIE_MCP_TOKEN
    delete process.env.ANNIE_MCP_TOKEN;
    const unauth = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(unauth.status).toBe(401);

    // Authorized MCP initialize + tools/list + recall_memory
    process.env.ANNIE_MCP_TOKEN = "test-mcp-secret";
    rememberNote(db, "web:web-sandbox", "WiFi code is obsidian-42");

    const listRes = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer test-mcp-secret" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as { result: { tools: Array<{ name: string }> } };
    expect(listJson.result.tools.map((t) => t.name)).toContain("recall_memory");

    const callRes = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer test-mcp-secret" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "recall_memory", arguments: { query: "WiFi" } },
      }),
    });
    expect(callRes.status).toBe(200);
    const callJson = (await callRes.json()) as { result: { content: Array<{ text: string }> } };
    expect(callJson.result.content[0].text).toContain("obsidian-42");
    db.close();
  });
});
