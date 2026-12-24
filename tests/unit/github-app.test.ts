import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { decryptSecret, encryptSecret } from "../../src/core/crypto.js";
import { finishGitHub, githubSignInUrl, githubToken, readGitHub, readGitHubState, signGitHubState } from "../../src/tools/github-app.js";

const env = { ...process.env };
const realFetch = globalThis.fetch;
beforeEach(() => Object.assign(process.env, { ENCRYPTION_KEY: "a".repeat(64), GITHUB_APP_CLIENT_ID: "id", GITHUB_APP_CLIENT_SECRET: "sec", GITHUB_APP_SLUG: "annie-app" }));
afterEach(() => {
  process.env = { ...env };
  globalThis.fetch = realFetch;
});

const db = (row: { a: string; r: string | null } | null = null) => {
  const saved: unknown[][] = [];
  return { saved, prepare: () => ({ bind: (...v: unknown[]) => ({ first: async () => row as never, run: async () => void saved.push(v) }) }) };
};
const answers = (by: Record<string, unknown>) => {
  const seen: Array<{ url: string; body: string; auth: string | null }> = [];
  globalThis.fetch = vi.fn(async (u: RequestInfo | URL, i?: RequestInit) => {
    seen.push({ url: String(u), body: String(i?.body ?? ""), auth: new Headers(i?.headers).get("authorization") });
    const key = Object.keys(by).find((k) => String(u).includes(k));
    return key ? Response.json(by[key]) : new Response("", { status: 404 });
  }) as typeof fetch;
  return seen;
};

it("only the person who started it can finish it", async () => {
  const seen = answers({ access_token: { access_token: "t" }, installations: { total_count: 1 } });
  const state = new URL(githubSignInUrl({ userId: "ada", app: false })).searchParams.get("state")!;
  expect(await finishGitHub(db(), "code", state, "bob")).toEqual({ ok: false });
  expect(await finishGitHub(db(), "code", state, null)).toEqual({ ok: false });
  expect(seen).toEqual([]);
  const d = db();
  expect(await finishGitHub(d, "code", state, "ada")).toEqual({ ok: true });
  expect(JSON.stringify(d.saved)).not.toContain('"t"');
  expect(seen[0].body).toContain("code_verifier=");
});

it("refuses a changed or old state", () => {
  const state = signGitHubState({ userId: "ada", app: true });
  expect(readGitHubState(state)).toEqual({ userId: "ada", app: true });
  expect(readGitHubState(`x${state}`)).toBeNull();
  expect(readGitHubState("")).toBeNull();
  expect(readGitHubState(state, Date.now() + 2 * 3600_000)).toBeNull();
});

it("sends them to pick repositories when none are picked", async () => {
  answers({ access_token: { access_token: "t" }, installations: { total_count: 0 } });
  const state = signGitHubState({ userId: "ada", app: false });
  expect((await finishGitHub(db(), "c", state, "ada")).next).toBe("https://github.com/apps/annie-app/installations/new");
});

it("renews a token that ran out, and still takes one pasted long ago", async () => {
  answers({ access_token: { access_token: "new", refresh_token: "r2", expires_in: 28800 } });
  const d = db({ a: encryptSecret(JSON.stringify(["old", 1])), r: encryptSecret("r1") });
  expect(await githubToken(d, "ada")).toBe("new");
  expect(decryptSecret(String(d.saved[0][3]))).toBe("r2");
  expect(await githubToken(db({ a: encryptSecret("ghp_old"), r: null }), "ada")).toBe("ghp_old");
  expect(await githubToken(db({ a: encryptSecret("sandbox-github-token"), r: null }), "ada")).toBeNull();
});

it("uses the token another request renewed a moment before", async () => {
  answers({ access_token: { error: "bad_refresh_token" } });
  const old = { a: encryptSecret(JSON.stringify(["old", 1])), r: encryptSecret("r1") };
  const rows = [old, { a: encryptSecret(JSON.stringify(["theirs", Date.now() + 9e6])), r: encryptSecret("r2") }];
  const d = { prepare: () => ({ bind: () => ({ first: async () => rows.shift() as never, run: async () => {} }) }) };
  expect(await githubToken(d, "ada")).toBe("theirs");
  expect(await githubToken(db(old), "ada")).toBeNull();
});

it("never says nothing is waiting when it could not check", async () => {
  answers({});
  const text = await readGitHub("t");
  expect(text).toContain("I could not check");
  expect(text).not.toContain("Nothing on GitHub");
  answers({ "search/issues": { items: [] } });
  expect(await readGitHub("t")).toBe("Nothing on GitHub is waiting for you.");
});

it("counts pull requests and issues apart", async () => {
  const i = { title: "Fix [it]", number: 4, html_url: "https://github.com/a/b/pull/4", updated_at: "2026-12-01T00:00:00Z", user: { login: "sam" } };
  answers({ "repos/a/b": [{ ...i, pull_request: {} }, { ...i, number: 5 }] });
  const text = await readGitHub(null, "a/b");
  expect(text).toContain("1 open pull request and 1 open issue.");
  expect(text).toContain("[a/b pull request 4: Fix  it ](https://github.com/a/b/pull/4) by sam");
});
