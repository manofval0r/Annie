import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { parseIntent, resetProviderCooldowns, selectHybridOrder } from "../../src/llm/provider.js";

describe("Round 15: Hybrid LLM Brain (Groq + Gemini Smart Router & Failover)", () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    resetProviderCooldowns();
    process.env.LLM_PROVIDER = "hybrid";
    process.env.GROQ_API_KEY = "test-groq-key";
    process.env.GEMINI_API_KEY = "test-gemini-key";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...savedEnv };
  });

  it("routes short commands to Groq first and complex/long prompts to Gemini first", () => {
    expect(selectHybridOrder("Remind me to go to school Tuesday 6pm")).toEqual(["groq", "gemini"]);
    expect(selectHybridOrder("Plan Saturday in Lisbon for two with a 60 euro budget")).toEqual(["gemini", "groq"]);
    expect(selectHybridOrder("x".repeat(250))).toEqual(["gemini", "groq"]);
  });

  it("fails over from Groq (429) to Gemini with x-goog-api-key header and cools down Groq", async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes("api.groq.com")) {
        return { ok: false, status: 429 };
      }
      // Verify Gemini key is sent in header, never in URL query string
      expect(url).not.toContain("test-gemini-key");
      const headers = init?.headers as Record<string, string>;
      expect(headers["x-goog-api-key"]).toBe("test-gemini-key");
      return {
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ intent: "remember_note", confidence: 0.96, params: { content: "Dentist is Dr. Silva" } }) }],
              },
            },
          ],
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await parseIntent("Remember my dentist is Dr. Silva");
    expect(res.intent).toBe("remember_note");
    expect(res.meta?.provider).toBe("gemini");
    expect(res.meta?.failover).toBe(true);

    // Groq is now in cooldown, so next short command routes straight to Gemini
    expect(selectHybridOrder("Check my unread emails")).toEqual(["gemini"]);
  });

  it("falls back cleanly to deterministic parser and fails fast when both providers are in cooldown", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    vi.stubGlobal("fetch", fetchMock);
    const res = await parseIntent("Remind me to go to school Tuesday 6pm");
    expect(res.intent).toBe("schedule_reminder");
    expect(res.meta?.provider).toBe("deterministic");
    expect(res.meta?.failover).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Second call during 30s cooldown must NOT hit fetch at all
    const res2 = await parseIntent("Check my unread emails");
    expect(res2.intent).toBe("gmail_check");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("propagates AbortSignal kill cleanly, does not trip cooldown on bad JSON, and fixes stale LLM dates", async () => {
    const ctrl = new AbortController();
    ctrl.abort("killed_by_user");
    await expect(parseIntent("Check my unread emails", ctrl.signal)).rejects.toThrow("killed_by_user");

    // Malformed JSON from Groq should fail over to Gemini without cooling down Groq
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("api.groq.com")) {
          return { ok: true, json: async () => ({ choices: [{ message: { content: "{not valid json" } }] }) };
        }
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        intent: "schedule_reminder",
                        confidence: 0.9,
                        params: { title: "Call dentist", eventAt: "2023-01-01T10:00:00Z" },
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      })
    );

    const ref = new Date("2026-11-29T10:00:00Z");
    const fixed = await parseIntent("Remind me to call dentist in 45 minutes", undefined, ref);
    expect(fixed.intent).toBe("schedule_reminder");
    expect(new Date(String(fixed.params.eventAt)).getTime() - ref.getTime()).toBe(45 * 60_000);
    // Groq was NOT put in cooldown by a JSON syntax error
    expect(selectHybridOrder("Check my unread emails")).toEqual(["groq", "gemini"]);
  });
});
