/**
 * Free-model switching. Every Groq chat call goes through `chatFetch`: when a model is out of
 * allowance or failing, the same request moves to the next free one, and the caller sees an
 * ordinary OpenAI-style response either way.
 */

type Ai = { run(model: string, input: Record<string, unknown>): Promise<unknown> };

interface Spare {
  id: string;
  send(body: Record<string, unknown>, signal?: AbortSignal | null): Promise<Response | null>;
}

let ai: Ai | undefined;
export function useAiBinding(binding: unknown): void {
  if (binding && typeof (binding as Ai).run === "function") ai = binding as Ai;
}

/** Model id -> time it is worth trying again. */
const resting = new Map<string, number>();
export function forgetRests(): void {
  resting.clear();
}

const answered = new WeakMap<Response, string>();
/** The model that really answered, when it was not the one asked for. */
export const answeredBy = (res: Response): string | undefined => answered.get(res);

function rest(id: string, res?: Response): void {
  const asked = Number(res?.headers.get("retry-after"));
  const left = (what: string) => `${res?.headers.get(`x-ratelimit-remaining-${what}`) ?? "?"}/${res?.headers.get(`x-ratelimit-limit-${what}`) ?? "?"}`;
  console.warn(`model rests: ${id} ${res?.status ?? "no reply"} after ${asked || "?"}s, requests ${left("requests")}, tokens ${left("tokens")}`);
  const seconds = Number.isFinite(asked) && asked > 0 ? Math.min(asked, 3600) : 30;
  resting.set(id, Date.now() + seconds * 1000);
}

const awake = (id: string) => (resting.get(id) ?? 0) <= Date.now();

/** Busy, used up, broken or withdrawn: worth asking someone else. A bad request is not. */
const moveOn = (status: number) => status === 429 || status === 402 || status === 404 || status >= 500;

function openAiStyle(id: string, url: string, key: string, model: string, keepEffort: boolean, more: Record<string, unknown> = {}): Spare {
  return {
    id,
    send: (body, signal) => {
      const { reasoning_effort, ...rest_ } = body;
      return fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ ...rest_, ...(keepEffort && reasoning_effort && /gpt-oss/.test(model) ? { reasoning_effort } : {}), ...more, model }),
        signal: signal ?? undefined,
        redirect: "manual",
      });
    },
  };
}

/** Cloudflare's own models run on the account's free daily allowance and need no key. */
function workersAi(binding: Ai, model: string): Spare {
  return {
    id: `workers-ai:${model}`,
    send: async (body) => {
      if (body.stream) return null;
      const out = (await binding.run(model, {
        messages: body.messages,
        max_tokens: body.max_tokens ?? 900,
        temperature: body.temperature ?? 0.2,
        // Told that JSON is wanted, gpt-oss writes it; untold, it answers with an empty tool call.
        ...(/gpt-oss/.test(model) ? { reasoning_effort: "low", ...(body.response_format ? { response_format: body.response_format } : {}) } : {}),
      })) as
        | { response?: unknown; choices?: Array<{ message?: { content?: string } }> }
        | undefined;
      const raw = out?.choices?.[0]?.message?.content ?? out?.response;
      const content = typeof raw === "string" ? raw : raw ? JSON.stringify(raw) : "";
      return content ? Response.json({ choices: [{ message: { content } }] }) : null;
    },
  };
}

/** The free models to try after the one asked for, best first. A provider takes part only when it is set up. */
function spares(asked: string, groqUrl: string, groqKey: string, groqDown: boolean): Spare[] {
  const env = process.env;
  const list: Spare[] = [];
  const otherGroq = [env.GROQ_MODEL || "openai/gpt-oss-20b", env.GROQ_ROUTER_MODEL || "openai/gpt-oss-120b"].find((m) => m !== asked);
  // Another Groq model only helps when this model is the problem, not when Groq itself is down.
  if (otherGroq && groqDown === false) list.push(openAiStyle(`groq:${otherGroq}`, groqUrl, groqKey, otherGroq, true));
  // The same large model as Groq's, on Cloudflare's own daily allowance; the older one only if that fails.
  if (ai) list.push(workersAi(ai, env.WORKERS_AI_MODEL || "@cf/openai/gpt-oss-120b"), workersAi(ai, "@cf/meta/llama-3.3-70b-instruct-fp8-fast"));
  if (env.CEREBRAS_API_KEY) list.push(openAiStyle("cerebras", "https://api.cerebras.ai/v1/chat/completions", env.CEREBRAS_API_KEY, env.CEREBRAS_MODEL || "gpt-oss-120b", true));
  // Its free hosts may train on what they are sent, and mail can be in it: only hosts that keep nothing.
  if (env.OPENROUTER_API_KEY) list.push(openAiStyle("openrouter", "https://openrouter.ai/api/v1/chat/completions", env.OPENROUTER_API_KEY, env.OPENROUTER_MODEL || "openrouter/free", false, { provider: { data_collection: "deny" } }));
  // Gemini is not listed: the callers already fall back to it themselves.
  return list;
}

/** Same shape as `fetch` for a Groq chat completion. `elsewhere`: Groq has just refused this one, so ask another host if there is one. */
export async function chatFetch(url: string, init: RequestInit, elsewhere = false): Promise<Response> {
  const notGroq = elsewhere && Boolean(ai);
  const body = JSON.parse(String(init.body)) as Record<string, unknown>;
  const asked = String(body.model ?? "");
  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  const first = `groq:${asked}`;
  let failed: Response | undefined;
  let thrown: unknown;

  if (!notGroq && awake(first)) {
    try {
      const res = await fetch(url, init);
      if (!moveOn(res.status)) return res;
      rest(first, res);
      failed = res;
    } catch (err) {
      if (init.signal?.aborted) throw err;
      rest(first);
      thrown = err;
    }
  }

  // Tool calls such as Groq's own search only exist there.
  if (!body.tools) {
    const groqDown = thrown !== undefined || (failed !== undefined && failed.status >= 500);
    for (const spare of spares(asked, url, groqKey, groqDown)) {
      if (!awake(spare.id) || (notGroq && spare.id.startsWith("groq:"))) continue;
      try {
        const res = await spare.send(body, init.signal);
        if (res?.ok) {
          console.info(`model switch: ${asked} -> ${spare.id}`);
          answered.set(res, spare.id.replace(/^groq:/, ""));
          return res;
        }
        if (res) rest(spare.id, res);
      } catch (err) {
        if (init.signal?.aborted) throw err;
        rest(spare.id);
      }
    }
  }

  if (failed) return failed;
  if (thrown) throw thrown;
  return new Response("every free model is resting", { status: 429 });
}
