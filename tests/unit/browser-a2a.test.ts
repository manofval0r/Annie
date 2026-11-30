import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseIntentDeterministic } from "../../src/llm/provider.js";
import { buildAnnieAgentCard, handleCinemaA2ARpc, handleRestaurantA2ARpc, runA2ANegotiation } from "../../src/tools/a2a.js";
import { isBlockedSessionDomain, parseCookieInput, validateBrowseUrl } from "../../src/tools/browser.js";
import { parseDuckDuckGoHtml } from "../../src/tools/web-search.js";
import { parseCurrencyQuery } from "../../src/tools/currency.js";
import { normalizeDiscordInteraction, pickStatusEmoji } from "../../src/channels/discord.js";

describe("Headless Browser SSRF & Intent Routing", () => {
  it("blocks non-HTTPS and private/local hosts", () => {
    expect(validateBrowseUrl("http://example.com").ok).toBe(false);
    expect(validateBrowseUrl("https://127.0.0.1/admin").ok).toBe(false);
    expect(validateBrowseUrl("https://169.254.169.254/latest/meta-data").ok).toBe(false);
    expect(validateBrowseUrl("https://192.168.1.5").ok).toBe(false);
    expect(validateBrowseUrl("https://news.ycombinator.com").ok).toBe(true);
  });

  it("parses browse_web, watch_url, and book_venue intents", () => {
    const b = parseIntentDeterministic("Browse https://news.ycombinator.com");
    expect(b.intent).toBe("browse_web");
    expect(b.params.url).toBe("https://news.ycombinator.com");

    const w = parseIntentDeterministic("Watch https://example.com for ticket drops");
    expect(w.intent).toBe("watch_url");
    expect(w.params.url).toBe("https://example.com");

    const r = parseIntentDeterministic("Book a table for 4 at Osteria tonight at 8pm");
    expect(r.intent).toBe("book_venue");

    const c = parseIntentDeterministic("Check available seats for Dune tonight and hold 2 tickets");
    expect(c.intent).toBe("book_venue");

    const p = parseIntentDeterministic("check events, plan my month");
    expect(p.intent).toBe("plan_schedule");
    expect(p.params.horizon).toBe("month");

    const s = parseIntentDeterministic("tell me more about the mobbin event deal");
    expect(s.intent).toBe("web_search");
    expect(s.params.checkGmailFirst).toBe(true);

    const f = parseIntentDeterministic("so what is it about?");
    expect(f.intent).toBe("help");

    const cur = parseIntentDeterministic("Convert $250 to NGN");
    expect(cur.intent).toBe("currency_convert");
    expect(cur.params.from).toBe("USD");
    expect(cur.params.to).toBe("NGN");
    expect(cur.params.amount).toBe(250);

    const del = parseIntentDeterministic("Delete my call Alex reminder");
    expect(del.intent).toBe("delete_reminder");
    expect(String(del.params.query).toLowerCase()).toContain("call alex");

    const stopCron = parseIntentDeterministic("cancel cron, dont watch it");
    expect(stopCron.intent).toBe("watch_url");
    expect(stopCron.params.action).toBe("stop");

    const draftReply = parseIntentDeterministic("Draft a reply to alex@example.com saying thanks");
    expect(draftReply.intent).toBe("gmail_action");
    expect(draftReply.params.action).toBe("reply");

    const starMail = parseIntentDeterministic("Star the email from Glassdoor");
    expect(starMail.intent).toBe("gmail_action");
    expect(starMail.params.action).toBe("star");

    expect(pickStatusEmoji("schedule_reminder", "completed")).toBe("🎉");
    expect(pickStatusEmoji("gmail_action", "awaiting_approval")).toBe("🤔");
    expect(pickStatusEmoji("quarantined", "quarantined")).toBe("🛡️");
    expect(pickStatusEmoji("help", "completed")).toBe("👍");
  });

  it("parses currency queries and Discord slash interactions", () => {
    expect(parseCurrencyQuery("how much is 50 GBP in EUR")).toEqual({ amount: 50, from: "GBP", to: "EUR" });
    const msg = normalizeDiscordInteraction({
      id: "123",
      type: 2,
      user: { id: "u-99" },
      data: { name: "annie", options: [{ name: "prompt", value: "Brief me for today" }] },
    });
    expect(msg?.channel).toBe("discord");
    expect(msg?.text).toBe("Brief me for today");
  });

  it("parses DuckDuckGo HTML search results cleanly", () => {
    const html = `<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fmobbin.com%2Fpricing">Mobbin Pricing &amp; Deals</a><a class="result__snippet">I&#x27;m saving 40% on annual design library plans.</a>`;
    const items = parseDuckDuckGoHtml(html, 5);
    expect(items.length).toBe(1);
    expect(items[0].url).toBe("https://mobbin.com/pricing");
    expect(items[0].domain).toBe("mobbin.com");
    expect(items[0].title).toBe("Mobbin Pricing & Deals");
    expect(items[0].snippet).toContain("I'm saving 40%");
  });

  it("parses both cookie header strings and Cookie-Editor JSON arrays", () => {
    const fromHeader = parseCookieInput("sid=abc123; theme=dark", "glassdoor.com");
    expect(fromHeader).toHaveLength(2);
    expect(fromHeader[0]).toMatchObject({ name: "sid", value: "abc123", domain: "glassdoor.com" });

    const fromJson = parseCookieInput('[{"name":"auth","value":"tok999","domain":".glassdoor.com"}]', "glassdoor.com");
    expect(fromJson).toHaveLength(1);
    expect(fromJson[0]).toMatchObject({ name: "auth", value: "tok999", domain: ".glassdoor.com" });
  });

  it("blocks master identity providers & payment portals and validates MV3 manifest", () => {
    expect(isBlockedSessionDomain("accounts.google.com")).toBe(true);
    expect(isBlockedSessionDomain("paypal.com")).toBe(true);
    expect(isBlockedSessionDomain("checkout.stripe.com")).toBe(true);
    expect(isBlockedSessionDomain("glassdoor.com")).toBe(false);
    expect(isBlockedSessionDomain("mobbin.com")).toBe(false);

    const manifest = JSON.parse(readFileSync("extension/manifest.json", "utf8")) as {
      manifest_version: number;
      permissions: string[];
    };
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(expect.arrayContaining(["activeTab", "cookies", "storage"]));
  });
});

describe("Linux Foundation A2A v1.0 Protocol & Venue Negotiation", () => {
  it("publishes a valid A2A v1.0 Agent Card for Annie", () => {
    const card = buildAnnieAgentCard("https://anny-bre.pages.dev");
    expect(card.supportedInterfaces[0].protocolVersion).toBe("1.0");
    expect(card.supportedInterfaces[0].url).toBe("https://anny-bre.pages.dev/a2a");
    expect(card.skills.length).toBeGreaterThanOrEqual(2);
  });

  it("negotiates restaurant tables and avoids calendar conflicts", async () => {
    const res = await runA2ANegotiation({
      prompt: "Book a table for 2 tonight",
      origin: "https://anny-bre.pages.dev",
      busyHours: [19], // busy at 7pm -> skips 7:15 PM, negotiates 8:45 PM
    });
    expect(res.venueType).toBe("restaurant");
    expect(res.slotLabel).toBe("8:45 PM");
    expect(res.conflictNote).toMatch(/Skipped 7:15 PM/i);
    expect(res.transcript.length).toBeGreaterThanOrEqual(4);
  });

  it("negotiates cinema seat grid and skips already-taken seats", async () => {
    const res = await runA2ANegotiation({
      prompt: "Check available seats for Dune tonight and hold 2 tickets",
      origin: "https://anny-bre.pages.dev",
      existingCinemaSeats: ["F4", "F5"],
    });
    expect(res.venueType).toBe("cinema");
    expect(res.seatsOrParty).toContain("G4");
    expect(res.seatsOrParty).toContain("G5");
    expect(res.seatGrid?.length).toBe(24);
  });

  it("handles JSON-RPC message/send on Restaurant and Cinema A2A endpoints", () => {
    const r = handleRestaurantA2ARpc(
      { jsonrpc: "2.0", id: 1, method: "message/send", params: { text: "Table for 4" } },
      ["7:15 PM"]
    );
    expect((r.result as any).artifacts[0].data.partySize).toBe(4);
    expect((r.result as any).artifacts[0].data.recommendedSlot).toBe("8:00 PM");

    const c = handleCinemaA2ARpc(
      { jsonrpc: "2.0", id: 2, method: "message/send", params: { text: "2 tickets" } },
      []
    );
    expect((c.result as any).artifacts[0].data.heldSeats).toEqual(["F4", "F5"]);
  });
});
