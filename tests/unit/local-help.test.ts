import { expect, it } from "vitest";
import { askedTranslation, localHelp, plainNigerianNews, parcel, power, purchase } from "../../src/tools/local-help.js";
import { nigeriaHolidays, whenIs } from "../../src/tools/nigeria-holidays.js";

it("knows a translation request from a sentence with a language in it", () => {
  expect(askedTranslation("Translate good morning, how are you? to Yoruba")).toEqual({ words: "good morning, how are you?", from: "english", to: ["yoruba"] });
  expect(askedTranslation("how do you say 'thank you' in Hausa?")).toEqual({ words: "thank you", from: "english", to: ["hausa"] });
  expect(askedTranslation("translate to igbo: I am coming")).toEqual({ words: "I am coming", from: "english", to: ["igbo"] });
  expect(askedTranslation("What does e kaaro mean in Yoruba?")).toEqual({ words: "e kaaro", from: "yoruba", to: ["english"] });
  for (const no of ["Find a Yoruba teacher in Lagos", "What is the capital in English law", "translate the email to Yoruba", "translate it to Hausa"]) expect(askedTranslation(no), no).toBeNull();
});

it("says so when the translator is down, and gives its words when it is not", async () => {
  expect((await localHelp("translate hello to yoruba"))?.text).toContain("could not translate");
  expect((await localHelp("translate hello to yoruba", undefined, async () => '{"yoruba":"Ẹ \\"n lẹ\\""}'))?.text).toContain('Ẹ "n lẹ"');
  expect((await localHelp("translate hello to yoruba", { run: async () => ({ translated_text: "Bawo" }) }))?.text).toContain("**Yoruba:** Bawo");
});

it("opens the right parcel page and leaves orders in mail to the agent", () => {
  expect(parcel("track my DHL package 1234567890")?.text).toContain("tracking-id=1234567890");
  expect(parcel("where is my parcel LX123456789CN")?.text).toContain("#nums=LX123456789CN");
  expect(parcel("track my GIG parcel")?.text).toContain("Send me the GIG Logistics tracking number");
  expect(parcel("where is my package from Jumia")).toBeNull();
  expect(parcel("track the price of Dune tickets")).toBeNull();
});

it("never pretends to have bought anything", () => {
  const p = purchase("buy ₦2,000 MTN airtime for 08031234567");
  expect(p?.text).toContain("nothing has been bought");
  expect(p?.text).toContain("**airtime, MTN, ₦2,000, 08031234567**");
  for (const no of ["how much is MTN data", "get me the data on inflation from the World Bank report I read", "remind me to buy airtime"]) expect(purchase(no), no).toBeNull();
});

it("says a power notice it could not read, not that there is none", async () => {
  expect((await power("any NEPA notice today?", async () => ({ summary: "", items: [] })))?.text).toContain("could not reach");
  expect((await power("any NEPA notice today?", async () => ({ summary: "", items: [{ title: "Public Notice.", link: "https://x.test/public-notice-612/", text: "Band A" }] })))?.text).toContain("[Public notice 612](https://x.test/public-notice-612/): Band A");
  expect(await power("Is there a power outlet near Gate 4")).toBeNull();
});

it("has Eid, Easter and the fixed days", () => {
  const y = nigeriaHolidays(2027).map((h) => `${h.date} ${h.name}`).join("\n");
  for (const d of ["2027-03-09 Eid al-Fitr (", "2027-05-16 Eid al-Adha (", "2027-03-26 Good Friday", "2027-03-29 Easter Monday", "2027-06-12 Democracy Day"]) expect(y).toContain(d);
  expect(nigeriaHolidays(2026).map((h) => h.date)).toContain("2026-04-06");
});

it("finds the next one asked for, and only when asked when", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  expect(whenIs("When is Eid?", now)?.date).toBe("2027-03-09");
  expect(whenIs("when is big sallah", now)?.date).toBe("2027-05-16");
  expect(whenIs("Remind me at Easter to call mum", now)).toBeNull();
  expect(whenIs("When is my meeting", now)).toBeNull();
});

it("sends only plain news requests to the papers' feeds", () => {
  for (const yes of ["Get me Nigerian politics news", "any Nigerian news?", "What's the latest Nigeria news today"]) expect(plainNigerianNews(yes), yes).toBe(true);
  for (const no of ["Nigerian news about fuel prices", "Is Nigeria in the news for football", "news"]) expect(plainNigerianNews(no), no).toBe(false);
});
