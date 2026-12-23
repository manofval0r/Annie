import { describe, expect, it } from "vitest";
import { liveSteps, runInteractiveBrowserTask, type BrowserStepAction, type InteractiveTaskOptions } from "../../src/tools/browser.js";

async function labels(actions: BrowserStepAction[], options: Partial<InteractiveTaskOptions> = {}) {
  const said: string[] = [];
  let n = 0;
  const page = {
    goto: async () => {},
    click: async () => {},
    type: async () => {},
    keyboard: { press: async () => {} },
    waitForNetworkIdle: async () => {},
    evaluate: async () => ({
      title: "Flix",
      finalUrl: "https://www.flix.test/",
      bodyText: "Films",
      hasPasswordInput: Boolean(options.login),
      elements: [
        { ref: 1, role: "link", label: "Now showing", tag: "a" },
        { ref: 2, role: "textbox", label: "Search films", tag: "input", type: "search" },
        { ref: 3, role: "textbox", label: "Password", tag: "input", type: "password" },
      ],
    }),
  };
  await runInteractiveBrowserTask("https://www.flix.test/", {
    puppeteerOverride: { launch: async () => ({ newPage: async () => page, close: async () => {} }) },
    planNextAction: async () => actions[n++] ?? { type: "done", answer: "ok" },
    onDoing: (label) => said.push(label),
    ...options,
  });
  return said;
}

describe("what she says while she browses", () => {
  it("names the site, the reading and each thing she does", async () => {
    expect(await labels([{ type: "click", ref: 1 }, { type: "type", ref: 2, text: "Dune part three" }])).toEqual([
      "Opening flix.test",
      "Reading the page",
      'Pressing "Now showing"',
      'Filling in "Search films"',
    ]);
  });

  it("says she is signing in, never what she types", async () => {
    const said = await labels([{ type: "type", ref: 3, text: "{{password}}" }], { login: { site: "flix.test", username: "ada", password: "hunter22" } });
    expect(said).toContain("Signing in to flix.test");
    expect(said.join()).not.toMatch(/hunter22|\{\{/);
  });

  it("shows one step under way, does not repeat itself, and keeps to the last few", () => {
    const sent: { label: string; state: string }[][] = [];
    const say = liveSteps((s) => sent.push(s));
    say("Opening flix.test");
    say("Opening flix.test");
    say("Reading the page");
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual([{ label: "Opening flix.test", state: "done" }, { label: "Reading the page", state: "doing" }]);
    for (let i = 0; i < 20; i++) say(`Pressing "${i}"`);
    expect(sent.at(-1)!.length).toBe(8);
    expect(sent.at(-1)!.at(-1)).toEqual({ label: 'Pressing "19"', state: "doing" });
  });
});
