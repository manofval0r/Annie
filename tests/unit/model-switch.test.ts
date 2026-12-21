import { afterEach, describe, expect, it, vi } from "vitest";
import { chatFetch, forgetRests, useAiBinding } from "../../src/llm/switch.js";

const URL_ = "https://api.groq.com/openai/v1/chat/completions";
const init = (model: string) => ({ method: "POST", body: JSON.stringify({ model, messages: [{ role: "user", content: "hi" }] }) });
const ok = (text: string) => Response.json({ choices: [{ message: { content: text } }] });
const said = async (res: Response) => ((await res.json()) as { choices: Array<{ message: { content: string } }> }).choices[0].message.content;

afterEach(() => {
  forgetRests();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("free-model switching", () => {
  it("moves to the next model when one is used up, and rests the used one", async () => {
    vi.stubEnv("GROQ_API_KEY", "k");
    const tried: string[] = [];
    vi.stubGlobal("fetch", async (_u: string, i: RequestInit) => {
      const model = JSON.parse(String(i.body)).model as string;
      tried.push(model);
      return model === "openai/gpt-oss-120b" ? new Response("", { status: 429, headers: { "retry-after": "600" } }) : ok(model);
    });
    expect(await said(await chatFetch(URL_, init("openai/gpt-oss-120b")))).toBe("openai/gpt-oss-20b");
    await chatFetch(URL_, init("openai/gpt-oss-120b"));
    expect(tried).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-20b", "openai/gpt-oss-20b"]);
  });

  it("uses Cloudflare's models when Groq is down", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    useAiBinding({ run: async () => ({ response: "from cloudflare" }) });
    expect(await said(await chatFetch(URL_, init("openai/gpt-oss-20b")))).toBe("from cloudflare");
  });

  it("does not switch on a bad request", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => (calls++, new Response("", { status: 400 })));
    expect((await chatFetch(URL_, init("openai/gpt-oss-20b"))).status).toBe(400);
    expect(calls).toBe(1);
  });
});
