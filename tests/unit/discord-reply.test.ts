import { afterEach, describe, expect, it, vi } from "vitest";
import { discordMessage, finishDiscordReply, normalizeDiscordInteraction } from "../../src/channels/discord.js";
import { telegramAdapter } from "../../src/channels/telegram.js";
import { asksForMore, choicesIn } from "../../src/worker.js";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; delete process.env.TELEGRAM_BOT_TOKEN; });

describe("Discord", () => {
  it("fits the limits, hides link previews and pings nobody", () => {
    const m = discordMessage(`${"line of text\n".repeat(400)}`);
    expect(m.content.length).toBeLessThanOrEqual(2000);
    expect(m.flags).toBe(4);
    expect(m.allowed_mentions).toEqual({ parse: [] });
  });
  it("carries a choice there and back", () => {
    const m = discordMessage("Shall I?", ["Yes, do it: Remind me about Dune tomorrow at 10am", "No, leave it", "x".repeat(120)]);
    const ids = m.components[0].components.map((b) => (b as { custom_id: string }).custom_id);
    expect(ids).toHaveLength(2);
    const back = normalizeDiscordInteraction({ type: 3, id: "1", member: { user: { id: "42" } }, data: { custom_id: ids[0] } });
    expect(back).toMatchObject({ senderId: "42", text: "Yes, do it: Remind me about Dune tomorrow at 10am" });
    expect(normalizeDiscordInteraction({ type: 3, id: "1", user: { id: "42" }, data: { custom_id: "other" } })).toBeNull();
  });
  it("puts the answer in place, and only at Discord's own address", async () => {
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (u: RequestInfo | URL) => (calls.push(String(u)), new Response("{}"))) as typeof fetch;
    await finishDiscordReply({ application_id: "../../evil", token: "t".repeat(40) }, discordMessage("x"));
    await finishDiscordReply({ application_id: "123456789", token: "t".repeat(40) }, discordMessage("x"));
    expect(calls).toEqual([`https://discord.com/api/v10/webhooks/123456789/${"t".repeat(40)}/messages/@original`]);
  });
});

describe("Telegram", () => {
  it("offers choices as taps that say their words", async () => {
    process.env.TELEGRAM_BOT_TOKEN = `123456789:${"A".repeat(35)}`;
    const sent: Array<{ reply_markup: unknown }> = [];
    globalThis.fetch = vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => (sent.push(JSON.parse(String(init?.body))), new Response("{}"))) as typeof fetch;
    await telegramAdapter.sendReply("1", "Shall I?", undefined, ["Yes, do it: x", "No, leave it"]);
    await telegramAdapter.sendReply("1", "Done.");
    expect(sent[0].reply_markup).toMatchObject({ keyboard: [[{ text: "Yes, do it: x" }], [{ text: "No, leave it" }]], one_time_keyboard: true });
    expect(sent[1].reply_markup).toEqual({ remove_keyboard: true });
  });
  it("leaves out suggestions nobody asked for", () => {
    expect(choicesIn({ reply: "It is sunny.", followUps: ["Brief me for today"] })).toEqual([]);
    expect(choicesIn({ reply: "Which one?", followUps: ["Ikeja", "Lekki"] })).toHaveLength(2);
  });
});

describe("reminders that need the talk", () => {
  it.each([["it", true], ["about it", true], ["the second one", true], ["Dune at Ikeja", false], ["", false]])("%s", (title, want) => expect(asksForMore("schedule_reminder", { title }, "remind me")).toBe(want));
  it("reads the mail before reminding", () => expect(asksForMore("gmail_check", {}, "Check my email about the Abuja trip and remind me on Monday at 9")).toBe(true));
});
