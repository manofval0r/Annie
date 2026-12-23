import { describe, expect, it, vi } from "vitest";
import { covers, readYes, riskOf, siteFor, startUrl, yesPhrase } from "../../src/core/site-tasks.js";
import { runInteractiveBrowserTask, type BrowserStepAction, type InteractiveTaskOptions, type PageObservation } from "../../src/tools/browser.js";

type El = { ref: number; role: string; label: string; tag: string; type?: string; value?: string };
type View = { url: string; text?: string; password?: boolean; elements: El[] };

/** Runs scripted steps against scripted pages and records what was really pressed and typed. */
async function run(views: View[], actions: BrowserStepAction[], options: Partial<InteractiveTaskOptions> = {}) {
  let at = 0;
  const clicked: string[] = [];
  const typed: string[] = [];
  const went: string[] = [];
  const planned: PageObservation[] = [];
  const page = {
    goto: vi.fn(async (u: string) => void went.push(u)),
    click: async (sel: string) => void clicked.push(sel),
    type: async (_: string, t: string) => void typed.push(t),
    keyboard: { press: async () => {} },
    waitForNetworkIdle: async () => {},
    evaluate: async () => {
      const v = views[Math.min(at++, views.length - 1)];
      return { title: "Page", finalUrl: v.url, bodyText: v.text ?? "", hasPasswordInput: Boolean(v.password), elements: v.elements };
    },
  };
  let n = 0;
  const result = await runInteractiveBrowserTask(views[0].url, {
    puppeteerOverride: { launch: async () => ({ newPage: async () => page, close: async () => {} }) },
    maxSteps: 14,
    planNextAction: async (obs) => {
      planned.push(obs);
      return actions[n++] ?? { type: "done", answer: "ok" };
    },
    ...options,
  });
  return { result, clicked, typed, went, planned };
}

const login = { site: "flix.test", username: "me@x.test", password: "s3cret!" };
const signIn: View = { url: "https://flix.test/login", password: true, elements: [{ ref: 1, role: "textbox", label: "Email", tag: "input", type: "email" }, { ref: 2, role: "textbox", label: "Password", tag: "input", type: "password" }, { ref: 3, role: "button", label: "Sign in", tag: "button" }] };
const account: View = { url: "https://flix.test/account/billing", text: "Credit card ending 1234. Billing address.", elements: [{ ref: 1, role: "button", label: "Cancel membership", tag: "button" }] };
const type = (ref: number, text: string): BrowserStepAction => ({ type: "type", ref, text });
const click = (ref: number): BrowserStepAction => ({ type: "click", ref });

describe("saved logins in the browser", () => {
  it("really signs in, then stops before cancelling", async () => {
    const r = await run([signIn, signIn, signIn, account], [type(1, "{{username}}"), type(2, "{{password}}"), click(3), click(1)], { login });
    expect(r.typed).toEqual(["me@x.test", "s3cret!"]);
    expect(r.result).toMatchObject({ handoffReason: "approval_needed", needs: "cancel" });
    expect(r.clicked).toHaveLength(3); // two fields and Sign in, never Cancel
  });
  it("cancels after a yes, but never deletes or pays on that yes", async () => {
    const yes = { login, yes: "cancel" as const };
    expect((await run([account], [click(1)], yes)).clicked).toHaveLength(1);
    const other = (label: string) => run([{ ...account, elements: [{ ref: 1, role: "button", label, tag: "button" }] }], [click(1)], yes);
    expect((await other("Delete my account")).result.needs).toBe("delete");
    const pay = await other("Pay now");
    expect(pay.result.handoffReason).toBe("payment_required");
    expect(pay.clicked).toEqual([]);
  });
  it("tries a password once", async () => {
    const r = await run([signIn], [type(2, "{{password}}"), type(2, "{{password}}")], { login });
    expect(r.typed).toEqual(["s3cret!"]);
    expect(r.result.handoffReason).toBe("login_failed");
  });
  it("stays on the site, and keeps the password from the planner", async () => {
    const r = await run([{ ...account, text: "Your password is s3cret!" }], [{ type: "goto", url: "https://evil.test/?x=1" }], { login });
    expect(r.went).toEqual([account.url]);
    expect(JSON.stringify(r.planned)).not.toContain("s3cret!");
    const led = await run([account, { ...account, url: "https://flix-test.evil.test/" }], [{ type: "scroll", direction: "down" }], { login });
    expect(led.result.handoffReason).toBe("blocked_navigation");
  });
});

describe("pages without a login", () => {
  const field = (label: string, kind = "text"): View => ({ url: "https://shop.test/", elements: [{ ref: 1, role: "textbox", label, tag: "input", type: kind }] });
  it("asks before Enter sends a form, but not for a search", async () => {
    const send: BrowserStepAction = { type: "type", ref: 1, text: "hi", submit: true };
    expect((await run([field("Your message")], [send])).result.needs).toBe("submit");
    expect((await run([field("Search films")], [send])).result.status).toBe("completed");
  });
  it("does not take a reCAPTCHA notice or a Buy now button for a wall", async () => {
    const view: View = { url: "https://shop.test/item", text: "Kettle, 20,000 naira. This site is protected by reCAPTCHA and the Google Privacy Policy applies.", elements: [{ ref: 1, role: "button", label: "Buy now", tag: "button" }] };
    expect((await run([view], [])).result.status).toBe("completed");
    expect((await run([view], [click(1)])).result.handoffReason).toBe("payment_required");
  });
});

describe("what a yes means", () => {
  it("reads labels, phrases and sites", () => {
    expect(["Cancel", "Cancel plan", "Delete account", "Accept offer", "Send", "Next page"].map((l) => riskOf(l, "button"))).toEqual([null, "cancel", "delete", "change", "submit", null]);
    expect(covers("submit", "cancel")).toBe(false);
    expect(readYes(yesPhrase("cancel", "flix.test", "cancel my flix"))).toEqual({ yes: "cancel", site: "flix.test", task: "cancel my flix" });
    const saved = ["netflix.com", "account.jumia.com.ng"];
    expect(siteFor("cancel my Netflix subscription", saved)).toBe("netflix.com");
    expect(siteFor("check my orders on jumia", saved)).toBe("account.jumia.com.ng");
    expect(siteFor("log in to spotify.com", saved)).toBe("spotify.com");
    expect(siteFor("cancel my netflix reminder", saved)).toBeNull();
    expect(startUrl("sign in to https://shop.test/orders/5.", "shop.test")).toBe("https://shop.test/orders/5");
    expect(startUrl("sign in to https://evil.test/shop.test", "shop.test")).toBe("https://shop.test");
    expect(siteFor("cancel my dentist appointment", saved)).toBeNull();
    expect(siteFor("cancel the invite to sam@gmail.com", saved)).toBeNull();
  });
});
