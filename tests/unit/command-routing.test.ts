import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseIntent } from "../../src/llm/provider.js";

// A model that answers everything with small talk, as the live one did to "/autopilot".
const chatter = () =>
  new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ intent: "help", confidence: 0.9, params: {} }) } }] }), { status: 200 });

describe("slash commands with a model configured", () => {
  const fetchMock = vi.fn(async () => chatter());
  beforeEach(() => {
    vi.stubEnv("LLM_PROVIDER", "groq");
    vi.stubEnv("GROQ_API_KEY", "test-key");
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([
    ["/autopilot", "manage_automation"],
    ["/brief", "daily_briefing"],
    ["/mail", "gmail_check"],
    ["/subs", "triage_renewal"],
    ["/watch", "watch_url"],
  ])("%s runs without asking the model", async (text, intent) => {
    expect((await parseIntent(text)).intent).toBe(intent);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the command's meaning when the model reads its words as something else", async () => {
    expect((await parseIntent("/recall the wifi password")).intent).toBe("recall_memory");
  });

  it("still asks the model about ordinary messages", async () => {
    await parseIntent("what should I cook tonight");
    expect(fetchMock).toHaveBeenCalled();
  });
});
