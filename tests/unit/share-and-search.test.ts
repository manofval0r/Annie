import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createApp } from "../../src/app.js";
import { createDb } from "../../src/db/client.js";

const SITE = "https://anny-bre.pages.dev/";
const meta = (html: string, key: string) =>
  html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1];

describe("link previews and search", () => {
  const app = createApp(createDb(":memory:"));

  it.each([
    ["/robots.txt", "text/plain"],
    ["/sitemap.xml", "application/xml"],
    ["/og-image.png", "image/png"],
    ["/apple-touch-icon.png", "image/png"],
    ["/icon-192.png", "image/png"],
    ["/icon-512.png", "image/png"],
    ["/favicon.svg", "image/svg+xml"],
  ])("serves %s as %s", async (path, type) => {
    const res = await app.request(path);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain(type);
  });

  it("lists only the public page in the sitemap", () => {
    const xml = readFileSync("public/sitemap.xml", "utf8");
    expect([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])).toEqual([SITE]);
  });

  // public/index.html is the built copy of web/index.html; a stale copy would drop the tags.
  it.each(["web/index.html", "public/index.html"])("%s has the tags without JavaScript", (file) => {
    const html = readFileSync(file, "utf8");
    expect(html).toContain(`<link rel="canonical" href="${SITE}" />`);
    expect(meta(html, "og:image")).toBe(`${SITE}og-image.png?v=2`);
    expect(meta(html, "twitter:card")).toBe("summary_large_image");
    expect(meta(html, "description")!.length).toBeLessThanOrEqual(155);
  });

  it("has a 1200x630 PNG small enough for WhatsApp previews", () => {
    const png = readFileSync("public/og-image.png");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.length).toBeLessThan(300_000);
  });
});
