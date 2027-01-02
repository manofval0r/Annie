import { describe, it, expect } from "vitest";
// @ts-expect-error plain JavaScript, served by Cloudflare Pages
import pages from "../../infra/cloudflare/pages-worker.js";

const served = async (path: string, cookie?: string) => {
  const env = { ASSETS: { fetch: async (r: Request | URL) => new Response(new URL(r instanceof URL ? r : r.url).pathname) } };
  return (await pages.fetch(new Request(`https://annie.test${path}`, cookie ? { headers: { cookie } } : {}), env)).text();
};

describe("the bare address", () => {
  it("shows the landing page to a new visitor", async () => {
    expect(await served("/")).toBe("/welcome");
    expect(await served("/", "theme=dark")).toBe("/welcome");
  });
  it("shows the chat to anyone with a session, and for links that carry a query", async () => {
    expect(await served("/", "theme=dark; annie_session=abc")).toBe("/");
    expect(await served("/?start")).toBe("/");
    expect(await served("/?login=netflix.com")).toBe("/");
    expect(await served("/privacy")).toBe("/privacy");
  });
});
