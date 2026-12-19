import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCommandList, parseSlashAndHash, tagFromName, SLASH_COMMANDS, STATIC_HASH_TAGS } from "../../src/core/commands.js";

describe("shortcut and tag list", () => {
  it("has five pinned shortcuts in the agreed order, and twenty-one in all", () => {
    const { commands } = buildCommandList();
    expect(commands).toHaveLength(21);
    expect(commands.filter((c) => c.pinned).map((c) => c.command)).toEqual(["brief", "cal", "mail", "remind", "watch"]);
  });

  it("marks what runs at once and what is a screen action", () => {
    const by = Object.fromEntries(buildCommandList().commands.map((c) => [c.command, c]));
    for (const n of ["brief", "autopilot", "subs", "undo", "stop"]) expect(by[n].runsNow).toBe(true);
    expect(by.clean.screenAction).toBe(true);
    expect(by.remind).toMatchObject({ runsNow: false, args: "what and when", will: "Set a reminder" });
    expect(by.brief.args).toBeNull();
  });

  it("offers a tag only on a command where it does something", () => {
    const by = Object.fromEntries(buildCommandList().commands.map((c) => [c.command, c.takes]));
    expect(by.remind).toEqual(["when", "send", "repeat", "place", "private"]);
    expect(by.watch).toEqual(["when", "send", "repeat"]);
    expect(by.cal).toContain("place");
    expect(by.stop).toEqual([]);
  });

  it("every shortcut has plain wording and a group, and still registers for Telegram", () => {
    for (const c of SLASH_COMMANDS) {
      expect(c.plain.length).toBeGreaterThan(2);
      expect(["Today", "Get done", "Memory", "Control Annie"]).toContain(c.group);
    }
    expect(SLASH_COMMANDS.filter((c) => c.registerRemote).length).toBe(19);
  });

  it("keeps one developer's places out of the shared list", () => {
    const names = STATIC_HASH_TAGS.map((t) => t.tag);
    for (const n of ["nutm", "lagos", "home"]) expect(names).not.toContain(n);
  });

  it("adds this person's places, and pins only home", () => {
    const { tags, aliases } = buildCommandList(["home", "School", "Gym 2"]);
    const get = (t: string) => tags.find((x) => x.tag === t)!;
    expect(get("home")).toMatchObject({ family: "place", group: "Place", pinned: true, onePerFamily: true, live: true });
    expect(get("school")).toMatchObject({ pinned: false, will: "use School" });
    expect(get("gym2").family).toBe("place");
    expect(aliases).toEqual({ urgent: "now", quiet: "later", push: "phone" });
  });

  it("drops names that cannot be a tag, repeats, and names that clash with a built-in tag", () => {
    const { tags } = buildCommandList(["", "123", "!!!", "urgent", "now", "home", "Home"]);
    expect(tags.filter((t) => t.tag === "now")).toHaveLength(1);
    expect(tags.some((t) => t.tag === "urgent" || t.tag === "")).toBe(false);
    expect(tags.filter((t) => t.tag === "home")).toHaveLength(1);
  });

  it("makes tags the parser itself accepts", () => {
    for (const n of ["School Run", "Tobi_K", "a".repeat(80)]) {
      const t = tagFromName(n)!;
      expect(parseSlashAndHash(`/remind #${t} go`).tags).toEqual([t]);
    }
    expect(tagFromName("9lives")).toBe("lives");
    expect(tagFromName("???")).toBeNull();
  });

  it("still reads the old urgency words", () => {
    expect(parseSlashAndHash("/remind #urgent call Tobi at 5")).toMatchObject({ command: "remind", urgency: "urgent", args: "call Tobi at 5" });
  });

  it("matches the list built into the phone app", () => {
    const built = JSON.parse(readFileSync("mobile/core/src/commands.json", "utf8"));
    expect(built).toEqual(JSON.parse(JSON.stringify(buildCommandList())));
  });
});
