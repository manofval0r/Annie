import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import { browserByCode, claimBrowser, keepBrowser, mayTakeOver, saysDone, saysLeave, signsInAlone, TAKEOVERS_A_DAY } from "../../src/core/takeover.js";
import { BrowserGone, runInteractiveBrowserTask, type BrowserStepAction, type InteractiveTaskOptions, type PageObservation } from "../../src/tools/browser.js";

process.env.TOKEN_ENCRYPTION_KEY ??= "a".repeat(64);
const LIVE = "https://live.browser.run/ui/view?wss=x&jwt=secret";

function makeD1() {
  const sql = new DatabaseSync(":memory:");
  sql.exec("CREATE TABLE users (id TEXT, is_sandbox INTEGER); INSERT INTO users VALUES ('ada', 0), ('guest', 1)");
  const stmt = (q: string, a: unknown[] = []) => ({
    bind: (...v: unknown[]) => stmt(q, v),
    first: async () => (sql.prepare(q).get(...(a as never[])) as never) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...(a as never[])) as never[] }),
    run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...(a as never[])).changes) } }),
  });
  return { prepare: (q: string) => stmt(q), sql } as never as Parameters<typeof mayTakeOver>[0] & { sql: DatabaseSync };
}

type View = { url: string; text?: string; password?: boolean; code?: boolean; elements?: { ref: number; role: string; label: string; tag: string; value?: string }[] };

async function run(view: View, options: Partial<InteractiveTaskOptions> = {}, actions: BrowserStepAction[] = []) {
  const seen: PageObservation[] = [];
  const ends: string[] = [];
  const page = {
    url: () => view.url,
    goto: vi.fn(async () => {}),
    click: async () => {},
    keyboard: { press: async () => {} },
    waitForNetworkIdle: async () => {},
    screenshot: async () => "abc",
    createCDPSession: async () => ({ send: async () => ({ devtoolsFrontendUrl: LIVE }) }),
    evaluate: async () => ({ title: "Page", finalUrl: view.url, bodyText: view.text ?? "", hasPasswordInput: Boolean(view.password), hasCodeInput: Boolean(view.code), elements: view.elements ?? [] }),
  };
  const browser = { sessionId: () => "sess-1", newPage: async () => page, pages: async () => [{ url: () => "about:blank" }, page], close: async () => void ends.push("close"), disconnect: async () => void ends.push("disconnect") };
  const launch = vi.fn(async () => browser);
  const result = await runInteractiveBrowserTask("https://flix.test/", {
    puppeteerOverride: { launch, connect: async () => browser },
    takeover: true,
    planNextAction: async (obs) => {
      seen.push(obs);
      return actions[seen.length - 1] ?? { type: "done", answer: "ok" };
    },
    ...options,
  });
  return { result, seen, ends, page, launch };
}

describe("handing the browser over", () => {
  it("keeps it open with a link at a sign-in, a code or a payment", async () => {
    for (const [view, reason] of [
      [{ url: "https://flix.test/login", password: true }, "sign_in_required"],
      [{ url: "https://flix.test/verify", code: true }, "code_needed"],
      [{ url: "https://flix.test/checkout", text: "Enter your card number and CVV" }, "payment_required"],
    ] as [View, string][]) {
      const r = await run(view);
      expect(r.result.handoffReason).toBe(reason);
      expect(r.result.open).toEqual({ sessionId: "sess-1", sites: ["flix.test"], liveUrl: LIVE });
      expect(r.ends).toEqual(["disconnect"]);
    }
  });
  it("closes it for someone who may not take over, and when the job is done", async () => {
    const guest = await run({ url: "https://flix.test/login", password: true }, { takeover: false });
    expect(guest.result.open).toBeUndefined();
    expect(guest.ends).toEqual(["close"]);
    expect((await run({ url: "https://flix.test/" })).ends).toEqual(["close"]);
  });
  it("waits for a yes without making a link", async () => {
    const r = await run({ url: "https://flix.test/account", elements: [{ ref: 1, role: "button", label: "Cancel membership", tag: "button" }] }, {}, [{ type: "click", ref: 1 }]);
    expect(r.result.needs).toBe("cancel");
    expect(r.result.open).toEqual({ sessionId: "sess-1", sites: ["flix.test"], liveUrl: undefined });
  });
});

describe("carrying on", () => {
  const resume = { sessionId: "sess-1", resume: { sites: ["flix.test"] } };
  it("uses the same page and never reads back what they typed", async () => {
    const r = await run({ url: "https://flix.test/account", elements: [{ ref: 1, role: "textbox", label: "Phone", tag: "input", value: "4242 4242" }] }, resume);
    expect(r.launch).not.toHaveBeenCalled();
    expect(r.page.goto).not.toHaveBeenCalled();
    expect(JSON.stringify([r.seen, r.result])).not.toContain("4242");
    expect(r.seen[0].elements[0].value).toBe("(filled)");
    expect(r.result.screenshotDataUrl).toBeUndefined();
  });
  it("hands it back when they are still on the bank's page, without reading it", async () => {
    const r = await run({ url: "https://bank.test/3ds", text: "Balance 900" }, resume);
    expect(r.result.handoffReason).toBe("elsewhere");
    expect(r.seen).toEqual([]);
    expect(r.result.open?.sites).toEqual(["flix.test"]);
  });
  it("sees a finished order as finished", async () => {
    const r = await run({ url: "https://flix.test/checkout/done", text: "Thank you for your order. Card number ending 4242. Order confirmed" }, resume);
    expect(r.result.status).toBe("completed");
  });
  it("says so when the browser has closed, and never opens another", async () => {
    const launch = vi.fn();
    await expect(run({ url: "https://flix.test/" }, { ...resume, puppeteerOverride: { launch, connect: async () => Promise.reject(new Error("gone")) } })).rejects.toBeInstanceOf(BrowserGone);
    expect(launch).not.toHaveBeenCalled();
  });
});

describe("the open browser on record", () => {
  const now = new Date("2026-12-23T10:00:00Z");
  const open = { sessionId: "sess-1", sites: ["flix.test"], task: "cancel my plan", liveUrl: LIVE };
  it("is taken once, by its owner, and its link then stops working", async () => {
    const db = makeD1();
    const code = await keepBrowser(db, "ada", open, now, 300_000);
    expect(JSON.stringify(db.sql.prepare("SELECT * FROM open_browsers").all())).not.toContain("live.browser.run");
    expect(await browserByCode(db, code, now)).toEqual({ site: "flix.test", liveUrl: LIVE });
    expect(await browserByCode(db, "0".repeat(48), now)).toBeNull();
    expect(await claimBrowser(db, "eve", now)).toBeNull();
    expect(await claimBrowser(db, "ada", now, "other.test")).toBeNull();
    const both = await Promise.all([claimBrowser(db, "ada", now), claimBrowser(db, "ada", now)]);
    expect(both.filter(Boolean)).toEqual([{ sessionId: "sess-1", sites: ["flix.test"], task: "cancel my plan" }]);
    expect(await browserByCode(db, code, now)).toBeNull();
    expect(await browserByCode(db, "", now)).toBeNull();
  });
  it("expires", async () => {
    const db = makeD1();
    const code = await keepBrowser(db, "ada", open, now, 300_000);
    const later = new Date(now.getTime() + 300_001);
    expect(await browserByCode(db, code, later)).toBeNull();
    expect(await claimBrowser(db, "ada", later)).toBeNull();
  });
  it("is for real accounts, a few times a day", async () => {
    const db = makeD1();
    expect(await mayTakeOver(db, "guest", now)).toBe(false);
    expect(await mayTakeOver(db, "nobody", now)).toBe(false);
    for (let i = 0; i < TAKEOVERS_A_DAY; i++) {
      expect(await mayTakeOver(db, "ada", now)).toBe(true);
      await keepBrowser(db, "ada", open, now, 300_000);
    }
    expect(await mayTakeOver(db, "ada", now)).toBe(false);
    expect(await mayTakeOver(db, "ada", new Date("2026-12-24T10:00:00Z"))).toBe(true);
  });
  it("hears done, leave it and signing in alone", () => {
    for (const t of ["I'm done, carry on", "done", "I've paid", "ok, I've signed in"]) expect(saysDone(t)).toBe(true);
    for (const t of ["I'm done with work, remind me to rest", "are you done?"]) expect(saysDone(t)).toBe(false);
    expect(saysLeave("No, leave it")).toBe(true);
    expect(saysLeave("leave it at the door")).toBe(false);
    expect(signsInAlone("I'll sign in myself on flix.test: cancel my plan")).toEqual({ site: "flix.test", task: "cancel my plan" });
  });
});
