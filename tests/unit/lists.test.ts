import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { askedList, runList } from "../../src/core/lists.js";
import { snoozeMinutes } from "../../src/core/snooze.js";
import { askedDocument, makePptx, slidePages } from "../../src/tools/documents.js";

function makeD1() {
  const sql = new DatabaseSync(":memory:");
  const stmt = (q: string, a: unknown[] = []) => ({
    bind: (...v: unknown[]) => stmt(q, v),
    first: async () => (sql.prepare(q).get(...(a as never[])) as never) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...(a as never[])) as never[] }),
    run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...(a as never[])).changes) } }),
  });
  return { prepare: (q: string) => stmt(q) };
}

describe("lists", () => {
  it("adds, reads back, ticks off and keeps people apart", async () => {
    const db = makeD1();
    const say = (who: string, text: string) => runList(db, who, askedList(text)!);
    expect(await say("a", "Add milk, eggs and bread to my shopping list")).toContain("- eggs");
    await say("a", "add Milk to my grocery list");
    expect(await say("a", "what's on my shopping list?")).toBe("**Your shopping list**\n- milk\n- eggs\n- bread");
    expect(await say("a", "tick off milk from my shopping list")).toContain("Removed milk.");
    expect(await say("b", "show my shopping list")).toBe("Your shopping list is empty.");
    expect(await say("a", "my lists")).toContain("shopping (2)");
    expect(await say("a", "clear my shopping list")).toContain("2 items");
  });
  it("leaves other requests alone", async () => {
    for (const t of ["add lunch with Sam to my calendar", "find me a list of films", "what did I put on the list of things for work yesterday?"]) expect(askedList(t)).toBeNull();
    expect(await runList(makeD1(), "a", askedList("show me the price list")!)).toBeNull();
  });
});

describe("snooze", () => {
  it("reads how long", () => {
    expect(["snooze", "snooze 1 hour", "remind me again in 15 mins", "remind me again tomorrow", "remind me again in half an hour"].map(snoozeMinutes)).toEqual([10, 60, 15, 1440, 30]);
    expect(snoozeMinutes("remind me to call mum in an hour")).toBeNull();
  });
});

describe("slides", () => {
  it("makes a real deck, one slide per heading", async () => {
    expect(askedDocument("make me slides about Lagos traffic")?.format).toBe("pptx");
    expect(slidePages("## A\n- one\n- two\n## B\ntext").map((p) => [p.heading, p.lines.length])).toEqual([["A", 2], ["B", 1]]);
    const file = await makePptx("Week", "## Monday\n- Standup");
    expect([file[0], file[1]]).toEqual([0x50, 0x4b]); // a zip
    expect(file.length).toBeGreaterThan(5000);
  });
});
