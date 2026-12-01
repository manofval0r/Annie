import { afterEach, describe, expect, it, vi } from "vitest";
import { checkWatchedUrlSmart, computeSemanticHash, normalizeForSemanticDiff } from "../../src/tools/browser.js";
import { searchWebOpen } from "../../src/tools/web-search.js";

describe("Round 17: HTTP-First Smart Watchers, Semantic Diff & SearXNG", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("ignores volatile timestamps and point/comment counters in semantic diff hashing", () => {
    const snapA = "Hacker News: Nvdriver Rust GPU driver (480 points, 2 hours ago, 265 comments) updated 14:32:05 UTC";
    const snapB = "Hacker News: Nvdriver Rust GPU driver (512 points, 3 hours ago, 290 comments) updated 15:10:44 UTC";
    const snapChanged = "Hacker News: New Open-Source Kernel Released (512 points, 3 hours ago, 290 comments)";

    expect(normalizeForSemanticDiff(snapA)).toBe(normalizeForSemanticDiff(snapB));
    expect(computeSemanticHash(snapA)).toBe(computeSemanticHash(snapB));
    expect(computeSemanticHash(snapA)).not.toBe(computeSemanticHash(snapChanged));
  });

  it("short-circuits on HTTP 304 Not Modified without launching Headless Chromium", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(null, { status: 304, headers: { etag: '"v42"' } })
    );
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const res = await checkWatchedUrlSmart("https://example.com/status", {
      etag: '"v42"',
      lastHash: "abc123def4567890",
      browserBinding: { unused: true },
    });

    expect(res.unchanged).toBe(true);
    expect(res.mode).toBe("http-304");
    expect(res.contentHash).toBe("abc123def4567890");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const callInit = mockFetch.mock.calls[0][1] as { headers?: Record<string, string> };
    expect(callInit.headers?.["If-None-Match"]).toBe('"v42"');
  });

  it("uses fast HTTP extraction when static HTML has meaningful content (0ms Chromium)", async () => {
    const html = `<html><head><title>Status Page</title></head><body><main>${"All systems operational across North America and Europe. ".repeat(6)}Updated 3 minutes ago.</main></body></html>`;
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(html, { status: 200, headers: { etag: '"v99"' } })
    ) as unknown as typeof fetch;

    const res = await checkWatchedUrlSmart("https://example.com/status", {
      browserBinding: { unused: true },
    });

    expect(res.mode).toBe("http-fast");
    expect(res.title).toBe("Status Page");
    expect(res.etag).toBe('"v99"');
    expect(res.contentHash).toHaveLength(16);
  });

  it("queries self-hosted SearXNG JSON API first when SEARXNG_URL is configured", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              title: "Cloudflare Agents SDK",
              url: "https://developers.cloudflare.com/agents",
              content: "Build stateful AI agents on Durable Objects.",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as unknown as typeof fetch;

    const res = await searchWebOpen("cloudflare agents", undefined, {
      searxngUrl: "https://search.example.org",
    });

    expect(res.source).toBe("SearXNG Open Metasearch");
    expect(res.results).toHaveLength(1);
    expect(res.results[0].domain).toBe("developers.cloudflare.com");
  });
});
