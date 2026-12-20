import { afterEach, describe, expect, it, vi } from "vitest";
import { parseIntent, resetProviderCooldowns } from "../../src/llm/provider.js";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetProviderCooldowns();
});

describe("a used-up router model", () => {
  it("hands over to the reply model", async () => {
    vi.stubEnv("LLM_PROVIDER", "groq");
    vi.stubEnv("GROQ_API_KEY", "k");
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const { model } = JSON.parse(String(init.body));
      asked.push(model);
      if (asked.length === 1) return new Response("{}", { status: 429 });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"intent":"help","confidence":0.9,"params":{}}' } }] }));
    }));
    const read = await parseIntent("hello there");
    expect(asked).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
    expect(read.meta?.model).toBe("openai/gpt-oss-20b");
  });
});
