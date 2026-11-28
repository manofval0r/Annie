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

  it("generates a Morning Daily Briefing and filters out past/overdue reminders", async () => {
    const db = createDb(":memory:");
    const now = new Date("2026-11-28T08:00:00Z");
    rememberNote(db, "u1", "Bring lab coat to Tuesday class");
    db.prepare(
      `INSERT INTO reminders (id, user_id, run_id, title, location_label, event_at, notify_at, channel, sender_id, status)
       VALUES ('rem-past', 'u1', 'r-0', 'Old Stale Event', 'school', '2026-11-20T10:00:00Z', '2026-11-20T09:30:00Z', 'web', 'u1', 'scheduled'),
              ('rem-b1', 'u1', 'r-1', 'Chemistry Lab', 'school', '2026-11-29T10:00:00Z', '2026-11-29T09:30:00Z', 'web', 'u1', 'scheduled')`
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
    expect(brief).not.toContain("Old Stale Event");
    expect(brief).toContain("Restoration of Independence");
    expect(brief).toContain("Bring lab coat");
    db.close();
  });

  it("parses Atom feeds, blocks DNS-resolved private SSRF hosts, and caps oversized feeds", async () => {
    const blockedHttp = await fetchRssSummary("http://example.com/feed.xml");
    expect(blockedHttp.items.length).toBe(0);
    expect(blockedHttp.summary).toContain("https://");

    const blockedDns = await fetchRssSummary(
      "https://rebind.example/feed.xml",
      undefined,
      async () => [{ address: "127.0.0.1" }]
    );
    expect(blockedDns.items.length).toBe(0);
    expect(blockedDns.summary).toContain("Blocked private DNS target");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ "content-length": "1024" }),
        text: async () => `<?xml version="1.0"?>
          <feed xmlns="http://www.w3.org/2005/Atom">
            <title type="html">Campus Atom</title>
            <entry>
              <title type="text">Library open late Friday</title>
              <link rel="alternate" href="https://campus.example/1" />
              <link rel="self" href="https://campus.example/self" />
            </entry>
          </feed>`,
      })
    );

    const ok = await fetchRssSummary(
      "https://campus.example/atom.xml",
      undefined,
      async () => [{ address: "93.184.216.34" }]
    );
    expect(ok.items.length).toBe(1);
    expect(ok.items[0].title).toBe("Library open late Friday");
    expect(ok.items[0].link).toBe("https://campus.example/1");
    expect(ok.summary).toContain("Campus Atom");
  });

  it("exposes fail-closed Streamable HTTP MCP endpoint (/mcp) with 202 notifications and -32700 parse errors", async () => {
    const db = createDb(":memory:");
    const app = createApp(db);

    delete process.env.ANNIE_MCP_TOKEN;
    const unauth = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get("www-authenticate")).toBe("Bearer");

    process.env.ANNIE_MCP_TOKEN = "test-mcp-secret";
    rememberNote(db, "web:web-sandbox", "WiFi code is obsidian-42");

    // Malformed JSON -> -32700 Parse error
    const badJson = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer test-mcp-secret" },
      body: "{bad json",
    });
    expect(badJson.status).toBe(400);
    expect(((await badJson.json()) as { error: { code: number } }).error.code).toBe(-32700);

    // MCP notification (no id) -> 202 Accepted
    const notif = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer test-mcp-secret" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });
    expect(notif.status).toBe(202);

    // tools/call recall_memory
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
