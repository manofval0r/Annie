import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it, vi } from "vitest";
import { asksOwn, needsAgent } from "../../src/core/agent.js";
import { signSessionToken } from "../../src/core/session.js";
import { resetProviderCooldowns } from "../../src/llm/provider.js";
import { askedSpending, spentSaid } from "../../src/tools/expenses.js";
import { askedNearby, askedTranslation, localHelp, plainNigerianNews, purchase, WHERE } from "../../src/tools/local-help.js";
import { askedForecast } from "../../src/tools/weather-card.js";
import worker from "../../src/worker.js";

const now = new Date("2026-12-24T20:00:00Z");
const realFetch = globalThis.fetch;
const env = { ...process.env };
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...env };
  resetProviderCooldowns();
  vi.useRealTimers();
});

it("takes a translation into several languages, from any language, however it is put", () => {
  const all = ["yoruba", "hausa", "igbo"];
  expect(askedTranslation("How do I say 'My mother is at the market and will be back in the evening' in Yoruba, Hausa and Igbo?")).toEqual({ words: "My mother is at the market and will be back in the evening", from: "english", to: all });
  expect(askedTranslation("abeg translate how are you to yoruba, hausa, and igbo")).toEqual({ words: "how are you", from: "english", to: all });
  expect(askedTranslation("Translate to Igbo and Hausa: I am coming")).toEqual({ words: "I am coming", from: "english", to: ["igbo", "hausa"] });
  expect(askedTranslation("translate 'e kaaro, se o ti jeun' from Yoruba to English")).toEqual({ words: "e kaaro, se o ti jeun", from: "yoruba", to: ["english"] });
  expect(askedTranslation("translate e kaaro to English")).toEqual({ words: "e kaaro", from: "", to: ["english"] });
  expect(askedTranslation("What does the Yoruba phrase 'e kaaro' mean in English?")).toEqual({ words: "e kaaro", from: "", to: ["english"] });
  for (const no of ["translate it to Yoruba", "How do I say no in a job interview", "What does inflation mean", "What does Yoruba culture say", "How do I say sorry to my mum"]) expect(askedTranslation(no), no).toBeNull();
});

it("translates every language asked, in one call, and says which it could not", async () => {
  const calls: string[] = [];
  const out = await localHelp("How do I say good evening in Yoruba, Hausa and Igbo?", undefined, async (system) => (calls.push(system), '{"yoruba":"E kaale","igbo":"Mgbede oma"}'));
  expect(calls).toHaveLength(1);
  expect(out?.text).toContain("**Yoruba:** E kaale");
  expect(out?.text).toContain("**Hausa:** I could not translate this one just now.");
  expect(out?.text).toContain("computer translation");
});

it("knows a plain request for Nigerian news, in pidgin too", () => {
  for (const yes of ["Give me today's top Nigerian news headlines", "Wetin dey happen for Naija today? Abeg give me the gist with links", "Latest news in Nigeria", "What's happening in Nigeria right now?", "any news from nigeria this morning", "Get me Nigerian politics news"]) expect(plainNigerianNews(yes), yes).toBe(true);
  for (const no of ["Nigerian news about fuel prices", "news", "What is the capital of Nigeria", "Latest news on the Super Eagles in Nigeria", "Tell me about Nigeria"]) expect(plainNigerianNews(no), no).toBe(false);
});

it("asks where for places near them, and takes the area as the answer", () => {
  expect(askedNearby("Pharmacies near me please")).toEqual({ amenity: "pharmacy" });
  expect(askedNearby("is there a bank nearby?")).toEqual({ amenity: "bank" });
  expect(askedNearby("find a good restaurant in Surulere")).toEqual({ amenity: "restaurant", placeLabel: "surulere" });
  const asked = [{ role: "user", text: "Pharmacies near me please" }, { role: "assistant", text: `${WHERE} Save your home in Integrations` }];
  expect(askedNearby("I'm around Yaba", asked)).toEqual({ amenity: "pharmacy", placeLabel: "yaba" });
  expect(askedNearby("Lekki phase one", asked)).toEqual({ amenity: "pharmacy", placeLabel: "lekki phase one" });
  for (const no of ["never mind", "what is the weather"]) expect(askedNearby(no, asked), no).toBeNull();
  for (const no of ["I'm around Yaba", "Remind me to go to the pharmacy near me", "My bank account in Lagos", "Which hospital in Lagos is best for eye surgery in children", "I work in a bank in Yaba", "What is a central bank"]) expect(askedNearby(no), no).toBeNull();
});

it("records spending said in everyday words, in their own money", () => {
  const got = (t: string) => { const e = spentSaid(t, "NGN", now); return e && [e.vendor, e.amount, e.currency]; };
  expect(got("I spent 4500 on lunch today")).toEqual(["Lunch", 4500, "NGN"]);
  expect(got("Just paid ₦12,000 for fuel")).toEqual(["Fuel", 12000, "NGN"]);
  expect(got("I spent 5k on data")).toEqual(["Data", 5000, "NGN"]);
  expect(got("I've just spent $20 at Amazon")).toEqual(["Amazon", 20, "USD"]);
  for (const no of ["I spent 2 hours on this", "I spent 3 days in Abuja", "How much did I spend?", "I paid attention", "I spent 2019 in Lagos"]) expect(got(no), no).toBeNull();
  expect(askedSpending("How much have I spent this month?")).toBe("this month");
  expect(askedSpending("how much did I spend today")).toBe("today");
  expect(askedSpending("how much money did I spend last month?")).toBe("last month");
  for (const no of ["how much did I spend last year", "how much is fuel", "I spent 500"]) expect(askedSpending(no), no).toBeNull();
});

it("gives the provider's own page and claims no payment", () => {
  expect(purchase("Buy me 2000 naira MTN airtime for 08031234567")?.text).toContain("(https://www.mtn.ng/)");
  const token = purchase("I need 5000 naira of light token for Ikeja Electric, pay it for me")?.text;
  expect(token).toContain("nothing has been bought");
  expect(token).toContain("(https://www.ikejaelectric.com/)");
  for (const no of ["I need the data on inflation", "I want to pay attention to the light"]) expect(purchase(no), no).toBeNull();
});

it("leaves what was done, and film times, to the one who checks", () => {
  for (const yes of ["So did you book it for me?", "have you sent the email", "What time is Mufasa showing at Filmhouse Lekki?"]) expect(needsAgent(yes), yes).toBe(true);
  expect(needsAgent("did you sleep well")).toBe(false);
});

function start() {
  const sql = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").sort()) sql.exec(readFileSync(`migrations/${f}`, "utf8"));
  const stmt = (q: string, a: unknown[] = []) => ({
    bind: (...v: unknown[]) => stmt(q, v),
    first: async () => (sql.prepare(q).get(...(a as never[])) as never) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...(a as never[])) as never[] }),
    run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...(a as never[])).changes) } }),
  });
  const db = { prepare: (q: string) => stmt(q), batch: async (all: Array<{ run: () => Promise<unknown> }>) => { for (const s of all) await s.run(); } };
  sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-own','o@e.test','O','2026-01-01')");
  const say = async (text: string) => (await (await worker.fetch(new Request("https://annie.test/message", { method: "POST", headers: { "content-type": "application/json", cookie: `annie_session=${signSessionToken("usr-own")}` }, body: JSON.stringify({ text, timeZone: "Africa/Lagos" }) }), { DB: db } as never)).json()) as { reply: string; followUps: string[] };
  return { sql, say };
}

it("adds up only what is on the spending list, in its own currency", async () => {
  const { say } = start();
  globalThis.fetch = vi.fn(async () => new Response("{}", { status: 503 })) as typeof fetch;
  expect((await say("How much have I spent this month?")).reply).toContain("You have not told me about any spending this month");
  await say("I spent 4500 on lunch today");
  await say("Just paid ₦12,000 for fuel");
  const total = (await say("How much have I spent this month?")).reply;
  expect(total).toContain("You have recorded **₦16,500** this month.");
  expect(total).not.toContain("Check these");
});

it("asks where, then looks around the place they name", async () => {
  const { say } = start();
  const asked: string[] = [];
  globalThis.fetch = vi.fn(async (u: RequestInfo | URL) => {
    asked.push(decodeURIComponent(String(u)));
    if (String(u).includes("nominatim")) return Response.json([{ lat: "6.51", lon: "3.37", display_name: "Yaba" }]);
    return Response.json({ elements: [{ lat: 6.51, lon: 3.37, tags: { name: "HealthPlus" } }] });
  }) as typeof fetch;
  expect((await say("Pharmacies near me please")).reply).toMatch(/^Where should I look\?/);
  expect(asked).toHaveLength(0);
  expect((await say("I'm around Yaba")).reply).toContain("HealthPlus");
  expect(asked[0]).toContain("q=yaba, Lagos, Nigeria");
});

it("reminds at the time they said, and early only for an event", async () => {
  const { sql, say } = start();
  const nudge = await say("Remind me in 2 hours to call the plumber");
  expect(nudge.reply).not.toContain("weather");
  const row = sql.prepare("SELECT event_at, notify_at FROM reminders").get() as { event_at: string; notify_at: string };
  expect(row.notify_at).toBe(row.event_at);
});

it("says so when a day looks empty only because no calendar is connected, and hides notes about tools", async () => {
  Object.assign(process.env, { LLM_PROVIDER: "groq", GROQ_API_KEY: "k" });
  const { say } = start();
  const replies = ['{"tool":"calendar","args":{"range":"tomorrow"}}', JSON.stringify({ tool: "final", args: { answer: "There are no events tomorrow.", next: ["book_venue with params.title='X'", "Remind me at 9am"] } })];
  globalThis.fetch = vi.fn(async (u: RequestInfo | URL) => (String(u).includes("groq") ? Response.json({ choices: [{ message: { content: replies.shift() ?? replies.at(-1) ?? "{}" } }] }) : new Response("{}", { status: 404 }))) as typeof fetch;
  const out = await say("Search the news and tell me what is on my calendar tomorrow");
  expect(out.reply).toContain("There are no events tomorrow.");
  expect(out.reply).toContain("Google Calendar is not connected");
  expect(out.followUps).toEqual(["Remind me at 9am"]);
});

it("never lets plain chat answer for a calendar or mailbox it cannot see", async () => {
  Object.assign(process.env, { LLM_PROVIDER: "groq", GROQ_API_KEY: "k" });
  const { sql, say } = start();
  const invented = "Your calendar shows a meeting at 10 AM with the Lagos team.";
  // The agent's model is resting; the small one is not, and makes a day up.
  globalThis.fetch = vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    if (!String(u).includes("groq")) return new Response("{}", { status: 404 });
    const body = String(init?.body ?? "");
    if (body.includes("gpt-oss-120b")) return new Response("{}", { status: 429 });
    return Response.json({ choices: [{ message: { content: body.includes("json_object") ? JSON.stringify({ intent: "help", confidence: 0.9, params: { reply: invented } }) : invented } }] });
  }) as typeof fetch;
  const day = (await say("Is it going to rain in Ibadan tomorrow, and what have I got on my calendar?")).reply;
  expect(day).not.toContain("Lagos team");
  expect(day).toMatch(/connect/i);
  expect(day).toContain("could only check your calendar");
  const mail = (await say("Do I have any new emails, and is there news of the strike?")).reply;
  expect(mail).not.toContain("Lagos team");
  expect(mail).toMatch(/connect/i);
  expect((await say("So did you book it for me?")).reply).toMatch(/^No, I have not\./);
  sql.exec("INSERT INTO approvals (id, run_id, user_id, action, used, created_at) VALUES ('a','r','usr-own','send_gmail_reply',1,'2026-12-24')");
  expect((await say("So did you send it?")).reply).toContain("I will not guess");
  expect((await say("Did you book it?")).reply).not.toMatch(/^No, I have not/);
});

it("tells a question about their own things from talk about calendars", () => {
  for (const yes of ["what have I got on my calendar?", "Do I have any meetings tomorrow", "Am I free on Friday?", "what's on my schedule today"]) expect(asksOwn(yes), yes).toBe("calendar");
  for (const yes of ["any new emails?", "check my inbox"]) expect(asksOwn(yes), yes).toBe("mail");
  for (const no of ["How do I share my calendar?", "Write an email to my boss", "What is a leap year?", "My calendar is a mess", "What are good questions for a meeting?"]) expect(asksOwn(no), no).toBeNull();
});

it("uses the second map when the first is busy", async () => {
  const { say } = start();
  globalThis.fetch = vi.fn(async (u: RequestInfo | URL) => {
    const s = String(u);
    if (s.includes("bounded=1")) return Response.json([{ lat: "6.49", lon: "3.38", type: "pharmacy", display_name: "HealthPlus, Tapa Street, Yaba, Lagos" }, { lat: "6.49", lon: "3.38", type: "bus_stop", display_name: "Pharmacy Bus Stop" }]);
    return s.includes("nominatim") ? Response.json([{ lat: "6.51", lon: "3.37", display_name: "Yaba" }]) : new Response("", { status: 502 });
  }) as typeof fetch;
  const out = (await say("pharmacies in Yaba")).reply;
  expect(out).toContain("HealthPlus, Tapa Street");
  expect(out).not.toContain("Bus Stop");
});

it("finds the area in their own city, and names the place it searched", async () => {
  const { say } = start();
  globalThis.fetch = vi.fn(async (u: RequestInfo | URL) => {
    const s = decodeURIComponent(String(u));
    if (s.includes("q=yaba, Lagos")) return Response.json([{ lat: "6.51", lon: "3.37", display_name: "Yaba, Lagos Mainland, Lagos, Nigeria" }]);
    if (s.includes("q=bodija, Lagos")) return Response.json([{ lat: "6.4", lon: "3.3", display_name: "Old Bodija Street, Lagos, Nigeria" }]);
    if (s.includes("q=bodija, Nigeria")) return Response.json([{ lat: "7.42", lon: "3.91", display_name: "Bodija, Ibadan, Oyo, Nigeria" }]);
    return Response.json(s.includes("overpass") ? { elements: [{ lat: 6.51, lon: 3.37, tags: { name: "HealthPlus" } }] } : []);
  }) as typeof fetch;
  expect((await say("pharmacies in Yaba")).reply).toContain("near Yaba, Lagos Mainland, Lagos");
  expect((await say("pharmacies in Bodija")).reply).toContain("near Bodija, Ibadan, Oyo");
});

it("reads the real forecast for the day asked, alone or beside the calendar", async () => {
  expect(askedForecast("Is it going to rain in Ibadan tomorrow?", "2026-12-24")).toEqual({ place: "Ibadan", ahead: 1 });
  expect(askedForecast("weather in Abuja on Saturday", "2026-12-24")).toEqual({ place: "Abuja", ahead: 2 });
  for (const no of ["weather in Lagos", "remind me to buy an umbrella tomorrow", "what is on tomorrow"]) expect(askedForecast(no, "2026-12-24"), no).toBeNull();
  const { say } = start();
  globalThis.fetch = vi.fn(async (u: RequestInfo | URL) => {
    const s = String(u);
    if (s.includes("nominatim")) return Response.json([{ lat: "7.38", lon: "3.95", display_name: "Ibadan, Oyo, Nigeria" }]);
    if (s.includes("open-meteo")) return Response.json({ daily: { time: ["2026-12-24", "2026-12-25"], weather_code: [51, 53], temperature_2m_max: [33, 32.4], temperature_2m_min: [22, 21.6], precipitation_probability_max: [2, 41], precipitation_sum: [0.1, 2] } });
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  expect((await say("Will it rain in Ibadan tomorrow?")).reply).toBe("**Ibadan, Friday 25 December:** 41% chance of rain, drizzle, 22 to 32°C, about 2 mm of rain.");
  const both = (await say("Is it going to rain in Ibadan tomorrow, and what have I got on my calendar?")).reply;
  expect(both).toContain("41% chance of rain");
  expect(both).toMatch(/connect/i);
});
