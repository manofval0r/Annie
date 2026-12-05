import { describe, expect, it } from "vitest";
import {
  buildDiscordCommandsPayload,
  buildTelegramCommandsPayload,
  parseSlashAndHash,
} from "../../src/core/commands.js";
import { normalizeDiscordInteraction } from "../../src/channels/discord.js";
import { parseIntent } from "../../src/llm/provider.js";

describe("Rounds 34-36: Unified / & # Commands, Discord & Telegram Parity", () => {
  it("parses leading /command (with @bot suffix) and inline #tags while ignoring URL fragments", () => {
    const p1 = parseSlashAndHash("/automate #nutm #telegram #urgent Every 3 days go to NUTM, Lagos");
    expect(p1.command).toBe("automate");
    expect(p1.tags).toEqual(["nutm", "telegram", "urgent"]);
    expect(p1.channels).toEqual(["telegram"]);
    expect(p1.urgency).toBe("urgent");
    expect(p1.args).toBe("Every 3 days go to NUTM, Lagos");

    const p2 = parseSlashAndHash("/brief@nianniebot #quiet");
    expect(p2.command).toBe("brief");
    expect(p2.urgency).toBe("quiet");

    const p3 = parseSlashAndHash("/watch https://example.com/tickets#vip #telegram");
    expect(p3.command).toBe("watch");
    expect(p3.tags).toEqual(["telegram"]);
    expect(p3.args).toBe("https://example.com/tickets#vip");
  });

  it("builds valid Telegram setMyCommands and Discord Global Slash Commands payloads", () => {
    const tg = buildTelegramCommandsPayload();
    expect(tg.length).toBeGreaterThanOrEqual(10);
    expect(tg.every((c) => /^[a-z0-9_]+$/.test(c.command))).toBe(true);
    expect(tg.some((c) => c.command === "ask_friend")).toBe(true);
    expect(tg.some((c) => c.command === "cat")).toBe(true);

    const dc = buildDiscordCommandsPayload();
    expect(dc.some((c) => c.name === "brief")).toBe(true);
    expect(dc.some((c) => c.name === "ask-friend" && c.options?.[0]?.name === "input")).toBe(true);
  });

  it("normalizes Discord type-2 slash command interactions with leading /", () => {
    const msg = normalizeDiscordInteraction({
      id: "12345",
      type: 2,
      user: { id: "u-99" },
      data: { name: "automate", options: [{ name: "input", value: "Every 3 days go to NUTM" }] },
    });
    expect(msg?.text).toBe("/automate Every 3 days go to NUTM");
    expect(msg?.channel).toBe("discord");
  });

  it("routes unified / commands deterministically across intents", async () => {
    expect((await parseIntent("/brief")).intent).toBe("daily_briefing");
    expect((await parseIntent("/automate #telegram Every 3 days go to NUTM")).intent).toBe("manage_automation");
    expect((await parseIntent("/ask-friend #tunde book two tickets this weekend")).intent).toBe("peer_coordinate");
    expect((await parseIntent("/subs")).intent).toBe("triage_renewal");
    expect((await parseIntent("/remember my passport expires in 2029")).intent).toBe("remember_note");
    expect((await parseIntent("/stop")).intent).toBe("cancel_run");
  });
});
