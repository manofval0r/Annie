import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";

const read = (name: string) => readFileSync(`web/public/${name}`, "utf8");
const PAGES = ["welcome", "privacy", "terms", "refunds", "delete-data"];

describe("public pages", () => {
  it("every local link goes to a page or file that exists", () => {
    for (const page of PAGES) {
      for (const [, path] of read(`${page}.html`).matchAll(/href="\/([a-z.-]*)"/g)) {
        if (path) expect(existsSync(`web/public/${path}`) || existsSync(`web/public/${path}.html`) || existsSync(`public/${path}`), `${page} -> /${path}`).toBe(true);
      }
    }
  });
  it("the privacy policy says what Google's review looks for", () => {
    expect(read("privacy.html")).toContain("including the Limited Use requirements");
  });
});
