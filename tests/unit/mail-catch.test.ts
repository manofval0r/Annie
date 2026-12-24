import { afterEach, expect, it, vi } from "vitest";
import { expenseForm, normalizeDiscordInteraction } from "../../src/channels/discord.js";
import { telegramAdapter, telegramDraft } from "../../src/channels/telegram.js";
import { offersFrom } from "../../src/core/files.js";
import { askedCatch, askedQuotes, catchAnswer, catchIn, readCatch } from "../../src/tools/mail-catch.js";
import { extractExpenseFromText } from "../../src/tools/expenses.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.TELEGRAM_BOT_TOKEN;
});
const now = new Date("2026-12-24T12:00:00Z");
const mail = (id: string, mine: boolean, to: string, body: string, daysAgo = 4) => ({
  id,
  labelIds: mine ? ["SENT"] : ["INBOX"],
  internalDate: String(now.getTime() - daysAgo * 86_400_000),
  payload: { mimeType: "text/plain", body: { data: Buffer.from(body).toString("base64url") }, headers: [{ name: "To", value: to }, { name: "From", value: mine ? "Me <me@x.test>" : to }, { name: "Subject", value: `About ${id}` }] },
});

it("knows when they ask who has not answered, or what they promised", () => {
  for (const t of ["Who hasn't replied to me?", "who has not got back to me", "which emails am I still waiting for a reply on? anyone not responded?", "Am I waiting on any replies"]) expect(askedCatch(t), t).toBe("waiting");
  for (const t of ["What did I promise people?", "what have I said I'd do this week", "did I promise anyone anything?"]) expect(askedCatch(t), t).toBe("promised");
  for (const t of ["Reply to Bola", "I'm waiting for the bus", "who is the president", "read my last email"]) expect(askedCatch(t), t).toBeNull();
});

it("finds who has not answered, in their own words, oldest first", () => {
  const got = catchIn("waiting", [
    [mail("a", true, "Bola <bola@x.test>", "Hi Bola. Can you send the invoice by Friday? Thanks.", 4)],
    [mail("b", true, "Ada <ada@x.test>", "Could you confirm the venue?", 9)],
    // Answered, a plain thank-you, a machine, and themselves.
    [mail("c", true, "Cy <cy@x.test>", "Are you free?"), mail("c2", false, "Cy <cy@x.test>", "Yes")],
    [mail("d", true, "Di <di@x.test>", "Thanks, all received.")],
    [mail("e", true, "no-reply@shop.test", "Can you help?")],
    [mail("f", true, "Me <me@x.test>", "Did I lock the door?")],
    // The question is in the older mail quoted below, and was not asked now.
    [mail("g", true, "Gee <gee@x.test>", "Noted with thanks. On Mon, 1 Dec 2026, Gee wrote: Can you come on Tuesday?")],
  ]);
  expect(got.map((g) => [g.to, g.said])).toEqual([["Ada", "Could you confirm the venue?"], ["Bola", "Can you send the invoice by Friday?"]]);
  expect(catchAnswer("waiting", got, now)).toContain("1. **Ada**, 9 days ago: “Could you confirm the venue?”");
});

it("lists promises that have a time, and nothing that is not one", () => {
  const got = catchIn("promised", [[mail("a", true, "Bola <b@x.test>", "Thanks. I'll send the report by Monday. Let me know by Friday. I will survive.")]]);
  expect(got.map((g) => g.said)).toEqual(["I'll send the report by Monday."]);
});

it("does not say nobody is waiting when Gmail could not be read", async () => {
  globalThis.fetch = vi.fn(async () => new Response("", { status: 500 })) as typeof fetch;
  await expect(readCatch("t", "waiting")).rejects.toThrow("500");
});

it("takes a request for quotes only with several addresses", () => {
  expect(askedQuotes("Ask a@x.test, B@y.test and a@x.test for a quote for 50 chairs")).toEqual(["a@x.test", "b@y.test"]);
  expect(askedQuotes("Ask a@x.test for a quote")).toBeNull();
  expect(askedQuotes("Invite a@x.test and b@y.test to lunch")).toBeNull();
});

it("offers what a receipt or letter holds, and only what is really in it", () => {
  const today = "Thursday 24 December 2026, 2026-12-24 (Africa/Lagos)";
  const block = "SHOPRITE Total 4,500.00 paid. Rent is due on 14 March 2027.";
  expect(offersFrom({ paid: { amount: "₦4,500.00", vendor: "Shoprite" }, dates: [{ what: "Rent due", date: "2027-03-14" }] }, block, today)).toEqual(["I spent ₦4,500.00 at Shoprite", "Remind me about Rent due on 14 March 2027 at 9am"]);
  // A misread amount, a day that is not there, one already gone, and nothing at all.
  expect(offersFrom({ paid: { amount: "₦45,000", vendor: "Shoprite" }, dates: [{ what: "Rent", date: "2027-03-22" }, { what: "Old", date: "2025-03-14" }] }, block, today)).toEqual([]);
  expect(offersFrom({}, block, today)).toEqual([]);
});

it("turns the Discord form into an expense", () => {
  expect(expenseForm()).toMatchObject({ type: 9, data: { custom_id: "expense" } });
  const field = (custom_id: string, value: string) => ({ type: 18, component: { type: 4, custom_id, value } });
  const said = normalizeDiscordInteraction({ type: 5, id: "1", user: { id: "42" }, data: { custom_id: "expense", components: [field("vendor", "fuel"), field("amount", "4,500")] } });
  expect(said?.text).toBe("I spent ₦4,500 at Fuel");
  expect(extractExpenseFromText(said!.text, now)).toMatchObject({ vendor: "Fuel", amount: 4500, currency: "NGN" });
});

it("shows a Telegram answer as it is written, only in private, and stops at the real one", async () => {
  process.env.TELEGRAM_BOT_TOKEN = `123456789:${"A".repeat(35)}`;
  const sent: Array<{ url: string; body: Record<string, unknown> }> = [];
  globalThis.fetch = vi.fn(async (u: RequestInfo | URL, i?: RequestInit) => (sent.push({ url: String(u), body: JSON.parse(String(i?.body)) }), new Response("{}"))) as typeof fetch;
  telegramDraft("-100200").delta("hello");
  expect(sent).toHaveLength(0);
  const d = telegramDraft("42");
  d.step("");
  d.delta("Hel");
  d.delta("lo");
  d.stop();
  d.delta(" again");
  expect(sent.map((s) => s.body.text)).toEqual(["Hel"]);
  expect(sent[0].url).toContain("/sendMessageDraft");
  await telegramAdapter.sendReply("42", "Shall I?", undefined, ["Yes, do it: x", "No, leave it", "Maybe"]);
  expect((sent[1].body.reply_markup as { keyboard: unknown }).keyboard).toEqual([[{ text: "Yes, do it: x", style: "success" }], [{ text: "No, leave it", style: "danger" }], [{ text: "Maybe" }]]);
});
