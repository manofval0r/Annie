import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../../src/core/app-auth.js";
import { getSessionUserId, signSessionToken } from "../../src/core/session.js";
import worker from "../../src/worker.js";

function makeD1() {
  const sql = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").sort()) sql.exec(readFileSync(`migrations/${f}`, "utf8"));
  const stmt = (query: string, args: unknown[] = []) => ({
    bind: (...v: unknown[]) => stmt(query, v),
    first: async () => (sql.prepare(query).get(...(args as never[])) as never) ?? null,
    all: async () => ({ results: sql.prepare(query).all(...(args as never[])) as never[] }),
    run: async () => ({ meta: { changes: Number(sql.prepare(query).run(...(args as never[])).changes) } }),
  });
  return { sql, prepare: (query: string) => stmt(query) };
}

const VERIFIER = "verifier-".padEnd(50, "x");
const CHALLENGE = createHash("sha256").update(VERIFIER).digest("base64url");
const ADA = { sub: "google-ada", email: "ada@example.com", name: "Ada" };

describe("worker: Android sign-in", () => {
  let db: ReturnType<typeof makeD1>;
  let profile: () => Response;
  let hubUser: string | null;

  const call = (path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) =>
    worker.fetch(
      new Request(`https://annie.test${path}`, {
        method: init.method ?? (init.body === undefined ? "GET" : "POST"),
        headers: { "Content-Type": "application/json", ...init.headers },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        redirect: "manual",
      }),
      {
        DB: db,
        GOOGLE_CLIENT_ID: "client",
        GOOGLE_CLIENT_SECRET: "secret",
        TELEGRAM_WEBHOOK_SECRET: "tg-secret",
        USER_HUB: {
          idFromName: (name: string) => name,
          get: (name: string) => ({
            fetch: async (req: Request) => {
              if (new URL(req.url).pathname === "/ws") hubUser = name;
              return new Response("{}");
            },
          }),
        },
      } as never
    );

  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const location = (res: Response) => new URL(res.headers.get("location")!);
  const startState = async (query = `client=android&code_challenge=${CHALLENGE}`) => {
    const res = await call(`/auth/google?${query}`);
    expect(res.status).toBe(302);
    return location(res).searchParams.get("state")!;
  };
  const finish = (state: string, query = "code=google-code") =>
    call(`/auth/google/callback?${query}&state=${encodeURIComponent(state)}`);
  const signIn = async () => {
    const code = location(await finish(await startState())).searchParams.get("code")!;
    const res = await call("/auth/token", { body: { grant_type: "authorization_code", code, code_verifier: VERIFIER } });
    expect(res.status).toBe(200);
    return (await res.json()) as {
      access_token: string;
      token_type: string;
      expires_in: number;
      refresh_token: string;
      user: { id: string; name: string; email: string };
    };
  };

  beforeEach(() => {
    db = makeD1();
    hubUser = null;
    profile = () => Response.json(ADA);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const url = String(input);
        if (url.includes("oauth2.googleapis.com/token")) return Response.json({ access_token: "g-access", refresh_token: "g-refresh" });
        if (url.includes("userinfo")) return profile();
        return new Response("{}");
      })
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    db.sql.close();
  });

  it("goes from Google back to the app, then to tokens for the right person", async () => {
    const back = await finish(await startState());
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toMatch(/^annie:\/\/auth\/callback\?code=[\w-]{43}$/);
    expect(back.headers.get("set-cookie")).toBeNull();

    const tokens = await signIn();
    expect(tokens).toMatchObject({ token_type: "Bearer", expires_in: 900, user: { name: "Ada", email: ADA.email } });
    const me = await call("/api/me", { headers: bearer(tokens.access_token) });
    expect(await me.json()).toMatchObject({ userId: tokens.user.id, authenticated: true, email: ADA.email });
    expect(me.headers.get("set-cookie")).toBeNull();
  });

  it("signs in to the same account as the web app", async () => {
    const web = await finish(await startState("returnTo=chat"));
    expect(location(new Response(null, { headers: { location: `https://annie.test${web.headers.get("location")}` } })).search).toContain("returnTo=chat");
    const webUser = getSessionUserId(web.headers.get("set-cookie")!.split(";")[0]);
    expect((await signIn()).user.id).toBe(webUser);
  });

  it("needs a proper challenge", async () => {
    for (const q of ["client=android", "client=android&code_challenge=short"]) {
      expect((await call(`/auth/google?${q}`)).status).toBe(400);
    }
  });

  it("tells the app when the person cancels or Google fails", async () => {
    expect((await finish(await startState(), "error=access_denied")).headers.get("location")).toBe("annie://auth/callback?error=cancelled");
    profile = () => new Response("down", { status: 503 });
    expect((await finish(await startState())).headers.get("location")).toBe("annie://auth/callback?error=failed");
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM app_login_codes").get()).toEqual({ n: 0 });
  });

  it("uses each Google round trip once", async () => {
    const state = await startState();
    await finish(state);
    expect((await finish(state)).headers.get("location")).toBe("annie://auth/callback?error=failed");
  });

  it("refuses bad grants the same way every time", async () => {
    for (const body of [
      {},
      { grant_type: "password" },
      { grant_type: "authorization_code", code: "nope", code_verifier: VERIFIER },
      { grant_type: "authorization_code", code: 5, code_verifier: {} },
      { grant_type: "refresh_token", refresh_token: "annie_rt.x.0.y" },
    ]) {
      const res = await call("/auth/token", { body });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_grant" });
    }
  });

  it("refreshes, then signs out", async () => {
    const first = await signIn();
    const res = await call("/auth/token", { body: { grant_type: "refresh_token", refresh_token: first.refresh_token } });
    expect(res.headers.get("cache-control")).toBe("no-store");
    const second = (await res.json()) as typeof first;
    expect(second.user).toEqual(first.user);
    expect((await call("/api/me", { headers: bearer(second.access_token) })).status).toBe(200);

    expect(await (await call("/auth/token/revoke", { body: { refresh_token: second.refresh_token } })).json()).toEqual({ ok: true });
    const after = await call("/auth/token", { body: { grant_type: "refresh_token", refresh_token: second.refresh_token } });
    expect(after.status).toBe(400);
  });

  it("acts as the signed-in person on messages, history and the live socket", async () => {
    const { access_token, user } = await signIn();
    const headers = bearer(access_token);
    const sent = (await (await call("/message", { headers, body: { text: "/start", senderId: "someone-else" } })).json()) as { runId: string };
    expect(db.sql.prepare("SELECT user_id FROM runs WHERE id = ?").get(sent.runId)).toEqual({ user_id: user.id });

    db.sql
      .prepare("INSERT INTO chat_messages (id, user_id, role, text, created_at) VALUES ('m-ada', ?, 'user', 'hello from ada', '2026-12-15T00:00:00Z')")
      .run(user.id);
    expect(JSON.stringify(await (await call("/api/messages", { headers })).json())).toContain("hello from ada");

    await call("/ws", { headers: { ...headers, Upgrade: "websocket" } });
    expect(hubUser).toBe(user.id);
  });

  it("answers 401 to a bad app token instead of treating the person as a guest", async () => {
    const expired = signAccessToken("usr-g-ada", Date.now() - 16 * 60_000);
    for (const token of [expired, "annie_at.forged.token"]) {
      for (const path of ["/api/me", "/api/messages", "/api/connections"]) {
        const res = await call(path, { headers: { ...bearer(token), cookie: `annie_session=${signSessionToken("usr-g-other")}` } });
        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: "invalid_token" });
      }
      expect((await call("/message", { headers: bearer(token), body: { text: "/start" } })).status).toBe(401);
    }
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM runs").get()).toEqual({ n: 0 });
  });

  it("leaves other kinds of Authorization alone", async () => {
    expect((await call("/api/admin/sync-commands", { method: "POST", headers: bearer("tg-secret") })).status).not.toBe(401);
    const me = await call("/api/me", { headers: { ...bearer("ext-123"), cookie: `annie_session=${signSessionToken("guest-1")}` } });
    expect(await me.json()).toMatchObject({ userId: "guest-1" });
  });
});
