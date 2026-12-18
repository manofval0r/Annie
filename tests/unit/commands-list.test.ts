import { describe, expect, it } from "vitest";
import { buildCommandList, parseSlashAndHash, tagFromName, SLASH_COMMANDS, STATIC_HASH_TAGS } from "../../src/core/commands.js";

describe("shortcut and tag list", () => {
  it("has five pinned shortcuts in the agreed order, and sixteen in all", () => {
    const { commands } = buildCommandList();
    expect(commands).toHaveLength(16);
    expect(commands.filter((c) => c.pinned).map((c) => c.command)).toEqual(["brief", "remind", "cal", "mail", "watch"]);
  });

  it("marks what runs at once and what is a screen action", () => {
    const by = Object.fromEntries(buildCommandList().commands.map((c) => [c.command, c]));
    for (const n of ["brief", "autopilot", "subs", "stop"]) expect(by[n].runsNow).toBe(true);
    expect(by.clean.screenAction).toBe(true);
    expect(by.remind.runsNow).toBe(false);
    expect(by.remind.args).toBe("what and when");
    expect(by.brief.args).toBeNull();
  });

  it("every shortcut has plain wording and a group, and still registers for Telegram", () => {
    for (const c of SLASH_COMMANDS) {
      expect(c.plain.length).toBeGreaterThan(2);
      expect(["Plan", "Check", "Annie"]).toContain(c.group);
    }
    expect(SLASH_COMMANDS.filter((c) => c.registerRemote).length).toBe(15);
  });

  it("keeps one developer's places out of the shared list", () => {
    const names = STATIC_HASH_TAGS.map((t) => t.tag);
    expect(names).not.toContain("nutm");
    expect(names).not.toContain("lagos");
    expect(names).not.toContain("home");
    expect(buildCommandList().tags.map((t) => t.tag)).not.toContain("lagos");
  });

  it("adds this person's places and friends, and pins only home", () => {
    const { tags } = buildCommandList(["home", "School", "Gym 2"], ["Tobi", "Ada Obi"]);
    const get = (t: string) => tags.find((x) => x.tag === t)!;
    expect(get("home")).toMatchObject({ group: "Where", pinned: true });
    expect(get("school")).toMatchObject({ group: "Where", pinned: false });
    expect(get("gym2").group).toBe("Where");
    expect(get("tobi")).toMatchObject({ group: "Friends", pinned: false });
    expect(get("adaobi").description).toBe("Ask Ada Obi\u2019s Annie");
  });

  it("drops names that cannot be a tag, repeats, and names that clash with a built-in tag", () => {
    const { tags } = buildCommandList(["", "123", "!!!", "urgent", "home", "Home"], ["email", "Tobi", "tobi"]);
    expect(tags.filter((t) => t.tag === "urgent")).toHaveLength(1);
    expect(tags.find((t) => t.tag === "urgent")!.group).toBe("How urgent");
    expect(tags.filter((t) => t.tag === "home")).toHaveLength(1);
    expect(tags.filter((t) => t.tag === "tobi")).toHaveLength(1);
    expect(tags.find((t) => t.tag === "email")!.group).toBe("Send it by");
    expect(tags.some((t) => t.tag === "")).toBe(false);
  });

  it("makes tags the parser itself accepts", () => {
    for (const n of ["School Run", "Tobi_K", "a".repeat(80)]) {
      const t = tagFromName(n)!;
      expect(parseSlashAndHash(`/remind #${t} go`).tags).toEqual([t]);
    }
    expect(tagFromName("9lives")).toBe("lives");
    expect(tagFromName("???")).toBeNull();
  });

  it("is honest about which tags act: only the channel tags do, and only as a hint", () => {
    const live = buildCommandList().tags.filter((t) => t.live).map((t) => t.tag).sort();
    expect(live).toEqual(["discord", "email", "push", "telegram"]);
    expect(parseSlashAndHash("/remind #urgent call Tobi at 5")).toMatchObject({ command: "remind", urgency: "urgent", args: "call Tobi at 5" });
  });
});
