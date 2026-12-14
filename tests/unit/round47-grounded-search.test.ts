import { afterEach, describe, expect, it, vi } from "vitest";
import { markdownToTelegramHtml } from "../../src/channels/telegram.js";
import {
  enrichLocalSearchQuery,
  searchWithGeminiGrounding,
  searchWithGroqBrowserSearch,
} from "../../src/llm/provider.js";

describe("Round 47: Grounded Local Web Search & Date/Location Injection", () => {
  const originalFetch = globalThis.fetch;
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const originalGroqKey = process.env.GROQ_API_KEY;
  const originalSearchModel = process.env.GEMINI_SEARCH_MODEL;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;
    if (originalGroqKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalGroqKey;
    if (originalSearchModel === undefined) delete process.env.GEMINI_SEARCH_MODEL;
    else process.env.GEMINI_SEARCH_MODEL = originalSearchModel;
    vi.restoreAllMocks();
  });

  it("enriches vague temporal/local queries with month, year, and saved home location", () => {
    const out = enrichLocalSearchQuery("Any good movies coming out to theaters soon?", {
      currentDate: "2026-12-14",
      location: "Lagos, Nigeria",
    });
    expect(out).toContain("December 2026");
    expect(out).toContain("Lagos, Nigeria");

    // Does not duplicate already-present city or year
    const alreadyScoped = enrichLocalSearchQuery("movies in Lagos 2026", {
      currentDate: "2026-12-14",
      location: "Lagos, Nigeria",
    });
    expect(alreadyScoped).toBe("movies in Lagos 2026");

    // Does not mutate non-local/non-temporal queries
    const factual = enrichLocalSearchQuery("who wrote Dune", {
      currentDate: "2026-12-14",
      location: "Lagos, Nigeria",
    });
    expect(factual).toBe("who wrote Dune");
  });

  it("calls Gemini with tools:[{googleSearch:{}}], injects location/date, parses groundingChunks, and falls back on model error", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.GEMINI_SEARCH_MODEL = "gemini-2.5-flash";

    const calls: Array<{ url: string; body: any }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      calls.push({ url, body });

      // Simulate primary model 404 -> triggers fallback model
      if (calls.length === 1) {
        return new Response("model not found", { status: 404 });
      }

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: "Here are 3 movies opening near Lagos this month:\n- **Avatar: Fire and Ash** (Dec 19)\n\nWant me to check showtimes at a cinema near you?",
                  },
                ],
              },
              groundingMetadata: {
                webSearchQueries: ["upcoming movies in cinemas Lagos December 2026"],
                groundingChunks: [
                  {
                    web: {
                      uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc123",
                      title: "Filmhouse Cinemas Lagos",
                    },
                  },
                  {
                    web: {
                      uri: "https://www.imdb.com/calendar/",
                      title: "IMDb Release Calendar",
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const res = await searchWithGeminiGrounding("Any good movies coming out to theaters soon?", {
      currentDate: "2026-12-14",
      timeZone: "Africa/Lagos",
      location: "Lagos, Nigeria",
      channel: "telegram",
    });

    expect(calls.length).toBe(2);
    expect(calls[0].body.tools).toEqual([{ googleSearch: {} }]);
    expect(calls[0].body.systemInstruction.parts[0].text).toContain("2026-12-14");
    expect(calls[0].body.systemInstruction.parts[0].text).toContain("Lagos, Nigeria");

    expect(res).not.toBeNull();
    expect(res!.text).toContain("Avatar: Fire and Ash");
    expect(res!.queries).toEqual(["upcoming movies in cinemas Lagos December 2026"]);
    expect(res!.sources.length).toBe(2);
    expect(res!.sources[0].domain).toBe("Filmhouse Cinemas Lagos");
    expect(res!.sources[1].domain).toBe("imdb.com");
  });

  it("falls back to Groq browser_search with strict future-only date prompt and 4-6 recommendation guidance", async () => {
    process.env.GROQ_API_KEY = "test-groq-key";
    let capturedBody: any = null;
    globalThis.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = init?.body ? JSON.parse(String(init.body)) : {};
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  "Here are 4 movies opening soon in Lagos:\n- **Dune: Part Three** (Dec 18, 2026)\n- **Avengers: Doomsday** (Dec 18, 2026)\n\nWant me to check showtimes near you?",
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const diags: string[] = [];
    const res = await searchWithGroqBrowserSearch(
      "Any good movies coming out to theaters soon?",
      { currentDate: "2026-12-14", timeZone: "Africa/Lagos", location: "Lagos" },
      undefined,
      diags
    );

    expect(capturedBody.model).toBe("openai/gpt-oss-20b");
    expect(capturedBody.tools).toEqual([{ type: "browser_search" }]);
    expect(capturedBody.tool_choice).toBe("required");
    expect(capturedBody.messages[0].content).toContain("December 14, 2026");
    expect(capturedBody.messages[0].content).toContain("BEFORE 2026-12-14");
    expect(capturedBody.messages[0].content).toContain("4 to 6");
    expect(res?.provider).toBe("Groq Live Search");
    expect(res?.text).toContain("Dune: Part Three");
  });

  it("flattens Markdown pipe tables and headings into clean mobile-friendly Telegram HTML bullets", () => {
    const md = [
      "### Movies hitting theaters soon",
      "| Release date | Film | Why it's worth seeing |",
      "|---|---|---|",
      "| Dec 18 | Avengers: Doomsday | Epic Marvel showdown. |",
      "| Dec 18 | Dune: Part Three | Climactic sci-fi sequel. |",
    ].join("\n");

    const html = markdownToTelegramHtml(md);
    expect(html).not.toContain("|---|");
    expect(html).not.toContain("###");
    expect(html).toContain("<b>Movies hitting theaters soon</b>");
    expect(html).toContain("• <b>Avengers: Doomsday</b> (Dec 18) — Epic Marvel showdown.");
    expect(html).toContain("• <b>Dune: Part Three</b> (Dec 18) — Climactic sci-fi sequel.");
  });
});
