import { afterEach, describe, expect, it, vi } from "vitest";
import { browseUrl } from "../../src/tools/browser.js";

const LD = JSON.stringify({ "@type": "ScreeningEvent", name: "Dune", startDate: "2026-12-18T19:30:00Z", offers: { price: "4500", priceCurrency: "NGN" } });
const HTML = `<html><head><title>Showtimes</title><script type="application/ld+json">${LD}</script></head><body>${"Today at the cinema. ".repeat(20)}</body></html>`;

function res(status: number, body = "", headers: Record<string, string> = {}) {
  return new Response(body, { status, headers });
}

afterEach(() => vi.unstubAllGlobals());

describe("browseUrl plain-fetch fallback", () => {
  it("follows a safe redirect and reads structured data", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(res(301, "", { location: "https://cinema.example/movies" }))
      .mockResolvedValueOnce(res(200, HTML, { "content-type": "text/html" }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await browseUrl("https://cinema.example/");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(out.url).toBe("https://cinema.example/movies");
    expect(out.structured?.[0].name).toBe("Dune");
    expect(out.summary).toContain("ScreeningEvent");
  });

  it("refuses a redirect to a private address", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(res(302, "", { location: "https://127.0.0.1/admin" })));
    await expect(browseUrl("https://cinema.example/")).rejects.toThrow(/blocked/i);
  });

  it("refuses a redirect to plain http", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(res(302, "", { location: "http://cinema.example/" })));
    await expect(browseUrl("https://cinema.example/")).rejects.toThrow(/blocked/i);
  });

  it("gives up after too many redirects", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => res(302, "", { location: "https://cinema.example/loop" })));
    await expect(browseUrl("https://cinema.example/")).rejects.toThrow(/too many redirects/i);
  });
});
