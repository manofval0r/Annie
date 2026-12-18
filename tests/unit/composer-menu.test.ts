import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addTag, BUILTIN_COMMANDS, BUILTIN_TAGS, hashMenu, keepTaken, parseServerList, slashMenu, willDo } from "../../web/src/components/composerMenu.js";

const cmd = (name: string) => BUILTIN_COMMANDS.find((c) => c.command === name)!;
const tag = (name: string) => BUILTIN_TAGS.find((t) => t.tag === name)!;
const names = (m: ReturnType<typeof hashMenu>) => m.rows.map((r) => (r.kind === "tag" ? r.tag.tag : ""));

describe("web input menu", () => {
  it("has the same built-in list as the server and the phone", () => {
    const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));
    expect(read("web/src/components/commands.json")).toEqual(read("mobile/core/src/commands.json"));
  });

  it("groups every shortcut under the design's headings", () => {
    const m = slashMenu(BUILTIN_COMMANDS, "", true);
    expect([...m.heads.values()]).toEqual(["Today", "Get done", "Memory", "Control Annie"]);
    expect(m.rows).toHaveLength(BUILTIN_COMMANDS.length);
  });

  it("offers only the tags the command takes, grouped by question", () => {
    const m = hashMenu(BUILTIN_TAGS, [], "", cmd("recall"));
    expect(names(m)).toEqual(["phone", "telegram", "email", "discord", "short", "detail", "ask", "draft", "private"]);
    expect([...m.heads.values()]).toEqual(["Send it to", "How I answer", "Privacy"]);
    expect(hashMenu(BUILTIN_TAGS, [], "", cmd("stop")).rows).toEqual([]);
    expect(names(hashMenu(BUILTIN_TAGS, ["now"], "no", null))).not.toContain("now");
  });

  it("keeps one of a family and drops what a command does not take", () => {
    expect(addTag(["now", "phone"], tag("later"), BUILTIN_TAGS)).toEqual(["phone", "later"]);
    expect(addTag(["short", "ask"], tag("detail"), BUILTIN_TAGS)).toEqual(["ask", "detail"]);
    expect(addTag(["phone"], tag("email"), BUILTIN_TAGS)).toEqual(["phone", "email"]);
    expect(keepTaken(["daily", "email"], cmd("recall"), BUILTIN_TAGS)).toEqual(["email"]);
  });

  it("says what will happen before sending", () => {
    expect(willDo(cmd("remind"), [tag("now"), tag("daily")])).toBe("I\u2019ll set a reminder, buzz you even in quiet hours and repeat every day.");
    expect(willDo(null, [tag("short")])).toBe("I\u2019ll answer you and keep it short.");
    expect(willDo(null, [])).toBe("");
  });

  it("ignores a list from a server that predates these fields", () => {
    expect(parseServerList({ commands: [{ command: "brief", description: "x" }], tags: [] })).toBeNull();
    expect(parseServerList({ commands: BUILTIN_COMMANDS, tags: BUILTIN_TAGS })).not.toBeNull();
  });
});
