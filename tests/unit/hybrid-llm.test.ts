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

  it("falls back cleanly to deterministic parser when both Groq and Gemini fail", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    const res = await parseIntent("Remind me to go to school Tuesday 6pm");
    expect(res.intent).toBe("schedule_reminder");
    expect(res.meta?.provider).toBe("deterministic");
    expect(res.meta?.failover).toBe(true);
  });
});
