import { describe, expect, it } from "vitest";
import { chatFile } from "../../src/tools/chat-export.js";

const rows = [
  { role: "user", text: "films?", channel: "telegram", ts: "2026-12-20T13:05:00Z" },
  { role: "annie", text: "**Out now**\n\n| Film | Day |\n|---|---|\n| [Dune](https://x.y/d) | 18 |", channel: null, ts: "2026-12-20T13:05:04Z" },
];
const now = new Date("2026-12-20T23:30:00Z");

describe("chat export", () => {
  it("stamps each message in the reader's zone", () => {
    const md = chatFile(rows, "md", "Africa/Lagos", now);
    expect(md.name).toBe("annie-chat-2026-12-21.md");
    expect(md.body).toContain("**You** · 2026-12-20 14:05 · telegram");
    expect(md.body).toContain("**Out now**");
  });

  it("writes plain text without the Markdown marks", () => {
    const txt = chatFile(rows, "txt", "Not/AZone", now).body;
    expect(txt).toContain("[2026-12-20 13:05] Annie: Out now");
    expect(txt).toContain("Film · Day\nDune (https://x.y/d) · 18");
    expect(txt).not.toMatch(/\*\*|\|/);
  });

  it("writes JSON that keeps the exact time", () => {
    expect(JSON.parse(chatFile(rows, "json", "Africa/Lagos", now).body).messages[0]).toMatchObject({ at: rows[0].ts, from: "You", channel: "telegram" });
  });
});
