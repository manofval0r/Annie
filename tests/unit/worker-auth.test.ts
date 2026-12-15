import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { signSessionToken } from "../../src/core/session.js";
import worker from "../../src/worker.js";

/** Minimal D1 facade over in-memory SQLite, loaded from the real migrations. */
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

const VICTIM = "usr-g-victim000001";

describe("worker: unsigned HTTP callers never resolve to a linked user", () => {
  let db: ReturnType<typeof makeD1>;

  const call = (path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) =>
    worker.fetch(
      new Request(`https://annie.test${path}`, {
        method: init.method ?? "GET",
        headers: { "Content-Type": "application/json", ...init.headers },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      }),
      { DB: db, TELEGRAM_WEBHOOK_SECRET: "tg-secret", ANNIE_MCP_TOKEN: "" } as never
    );

  const link = (channel: string, senderId: string, userId = VICTIM) =>
    db.sql
      .prepare("INSERT INTO channel_identities (id, channel, sender_id, user_id, verified_at) VALUES (?, ?, ?, ?, ?)")
      .run(`ci-${channel}-${senderId}`, channel, senderId, userId, new Date().toISOString());

  const runOwner = (runId: string) =>
    (db.sql.prepare("SELECT user_id FROM runs WHERE id = ?").get(runId) as { user_id: string }).user_id;

  const send = async (body: Record<string, unknown>, headers?: Record<string, string>) => {
    const res = await call("/message", { method: "POST", headers, body: { text: "/start", ...body } });
    expect(res.status).toBe(200);
    return (await res.json()) as { runId: string; reply: string };
  };

  const cookie = (uid: string) => ({ cookie: `annie_session=${signSessionToken(uid)}` });

  beforeEach(() => {
    // The Telegram webhook replies/reacts over the network; keep tests offline.
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    db = makeD1();
    link("telegram", "555");
    link("web", "victim-web");
    link("web", "web-user");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    db.sql.close();
  });

  it("POST /message cannot borrow a linked chat or web identity", async () => {
    expect(runOwner((await send({ channel: "telegram", senderId: "555" })).runId)).not.toBe(VICTIM);
    expect(runOwner((await send({ channel: "web", senderId: "victim-web" })).runId)).not.toBe(VICTIM);
  });

  it("POST /message cannot rebind or disconnect someone's linked chat", async () => {
    db.sql
      .prepare("INSERT INTO link_codes (code, user_id, expires_at, used) VALUES ('LINK-111111', 'usr-attacker', ?, 0)")
      .run(new Date(Date.now() + 60_000).toISOString());
    await send({ channel: "telegram", senderId: "555", text: "/start LINK-111111" });
    await send({ channel: "telegram", senderId: "555", text: "/disconnect confirm" });
    const row = db.sql.prepare("SELECT user_id FROM channel_identities WHERE channel = 'telegram' AND sender_id = '555'").get();
    expect(row).toMatchObject({ user_id: VICTIM });
  });

  it("POST /kill/:runId rejects an unsigned caller naming the owner's chat", async () => {
    db.sql
      .prepare("INSERT INTO runs (id, user_id, channel, sender_id, intent, status, estimated_cost_usd, created_at) VALUES ('r-victim', ?, 'telegram', '555', 'help', 'running', 0, ?)")
      .run(VICTIM, new Date().toISOString());
    for (const body of [{ channel: "telegram", senderId: "555" }, { senderId: "victim-web" }]) {
      expect((await call("/kill/r-victim", { method: "POST", body })).status).toBe(404);
    }
    expect((await call("/kill/r-victim", { method: "POST", headers: cookie(VICTIM) })).status).toBe(200);
  });

  it("query/body senderId routes do not hand out the linked user", async () => {
    for (const path of ["/api/connections?senderId=victim-web", "/api/events?senderId=victim-web"]) {
      expect(((await (await call(path)).json()) as { userId: string }).userId).toBe("web:victim-web");
    }
    const linkCode = await call("/api/link-code", { method: "POST", body: { senderId: "victim-web" } });
    expect(((await linkCode.json()) as { userId: string }).userId).toBe("web:victim-web");

    db.sql
      .prepare("INSERT INTO background_tasks (id, user_id, url, label, channel, sender_id, status, change_count, created_at) VALUES ('wt-1', ?, 'https://example.com', 'secret', 'web', 'x', 'active', 0, ?)")
      .run(VICTIM, new Date().toISOString());
    expect(await (await call("/api/watchers")).json()).toEqual({ watchers: [] });
  });

  it("only bearer-protected /mcp still looks up a caller-named identity", () => {
    const src = readFileSync("src/worker.ts", "utf8");
    expect(src.match(/sessionUid \?\? \(await resolveUserId|cookie"\)\) \?\? \(await resolveUserId/g)).toHaveLength(1);
  });

  it("/mcp stays closed without its token", async () => {
    expect((await call("/mcp?senderId=victim-web", { method: "POST", body: {} })).status).toBe(401);
  });

  it("signed sessions, guests and the judge sandbox keep working", async () => {
    expect(runOwner((await send({ channel: "web", senderId: "web-sandbox" }, cookie(VICTIM))).runId)).toBe(VICTIM);
    expect(runOwner((await send({ channel: "web", senderId: "web-sandbox" }, cookie("guest-abc"))).runId)).toBe("guest-abc");
    expect(runOwner((await send({ channel: "web", senderId: "web-sandbox" })).runId)).toBe("web:web-sandbox");

    expect((await call("/api/sandbox", { method: "POST", body: {} })).status).toBe(200);
    expect(runOwner((await send({ channel: "web", senderId: "web-sandbox" })).runId)).toBe("usr-sandbox");
  });

  it("the signed Telegram webhook and extension token still resolve the linked user", async () => {
    const res = await call("/webhooks/telegram", {
      method: "POST",
      headers: { "x-telegram-bot-api-secret-token": "tg-secret" },
      body: { message: { message_id: 1, date: 1, text: "/start", chat: { id: 555 } } },
    });
    expect(runOwner(((await res.json()) as { runId: string }).runId)).toBe(VICTIM);

    link("extension", createHash("sha256").update("ext-token").digest("hex"));
    db.sql
      .prepare("INSERT INTO oauth_connections (id, user_id, provider, encrypted_access_token, scopes, created_at) VALUES ('bs-1', ?, 'browser:example.com', 'x', 'browser:session', ?)")
      .run(VICTIM, new Date().toISOString());
    const del = await call("/api/browser-session/example.com", {
      method: "DELETE",
      headers: { authorization: "Bearer ext-token" },
    });
    expect(del.status).toBe(200);
    expect(db.sql.prepare("SELECT id FROM oauth_connections WHERE id = 'bs-1'").get()).toBeUndefined();
  });

  const remind = (id: string, userId: string, eventAt = new Date(Date.now() + 3600_000).toISOString()) =>
    db.sql
      .prepare("INSERT INTO reminders (id, user_id, run_id, title, event_at, notify_at, channel, sender_id) VALUES (?, ?, ?, ?, ?, ?, 'web', 'x')")
      .run(id, userId, `run-${id}`, `title-${id}`, eventAt, eventAt);

  const reminderStatus = (id: string) =>
    (db.sql.prepare("SELECT status FROM reminders WHERE id = ?").get(id) as { status: string }).status;

  describe("POST /api/voice-escalate", () => {
    const dialled = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("telnyx"));
    const body = { toNumber: "+15551234567", message: "hi" };

    beforeEach(() => {
      vi.stubEnv("TELNYX_API_KEY", "key");
      vi.stubEnv("TELNYX_FROM_NUMBER", "+15550000000");
    });
    afterEach(() => vi.unstubAllEnvs());

    it("does not dial a caller-chosen number without the admin secret", async () => {
      const callers: Record<string, string>[] = [{}, cookie("guest-abc"), cookie(VICTIM), { authorization: "Bearer wrong!!!!" }];
      for (const headers of callers) {
        expect((await call("/api/voice-escalate", { method: "POST", headers, body })).status).toBe(401);
      }
      expect(dialled()).toHaveLength(0);
    });

    it("still dials for the operator and still speaks in the browser for everyone", async () => {
      await call("/api/voice-escalate", { method: "POST", headers: { authorization: "Bearer tg-secret" }, body });
      expect(dialled()).toHaveLength(1);
      const spoken = await call("/api/voice-escalate", { method: "POST", body: { message: "hi" } });
      expect(await spoken.json()).toMatchObject({ mode: "web_speech_fallback", spokenText: "hi" });
    });
  });

  it("POST /api/debug/tick only runs the caller's own reminders and renewals", async () => {
    remind("victim", VICTIM);
    remind("own", "guest-abc");
    db.sql
      .prepare("INSERT INTO subscriptions (id, user_id, vendor, amount, next_renewal_at, created_at) VALUES ('s-victim', ?, 'secretvendor', 1, ?, ?)")
      .run(VICTIM, new Date(Date.now() + 9 * 24 * 3600_000).toISOString(), new Date().toISOString());
    const nowOverride = new Date(Date.now() + 8 * 24 * 3600_000).toISOString();

    const unsigned = await call("/api/debug/tick", { method: "POST", body: { nowOverride } });
    expect(await unsigned.json()).toEqual({ processed: 0, alerts: [] });
    const own = await call("/api/debug/tick", { method: "POST", headers: cookie("guest-abc"), body: { nowOverride } });
    const text = await own.text();
    expect(text).toContain("title-own");
    expect(text).not.toMatch(/title-victim|secretvendor/);
    expect(reminderStatus("victim")).toBe("scheduled");
  });

  it("POST /a2a never reports another user's busy times", async () => {
    const theirs = new Date(Date.now() + 3600_000).toISOString();
    const mine = new Date(Date.now() + 7200_000).toISOString();
    remind("victim", VICTIM, theirs);
    remind("own", "guest-abc", mine);
    const rpc = { jsonrpc: "2.0", id: 1 };

    const unsigned = await call("/a2a", { method: "POST", body: rpc });
    expect(unsigned.status).toBe(401);
    expect(await unsigned.text()).not.toContain(theirs);
    const own = await (await call("/a2a", { method: "POST", headers: cookie("guest-abc"), body: rpc })).text();
    expect(own).toContain(mine);
    expect(own).not.toContain(theirs);
  });

  it("/api/admin/sync-commands needs the admin secret, not just a session", async () => {
    for (const headers of [{}, cookie("guest-abc"), cookie(VICTIM)]) {
      expect((await call("/api/admin/sync-commands", { method: "POST", headers })).status).toBe(401);
    }
    const ok = await call("/api/admin/sync-commands", { method: "POST", headers: { authorization: "Bearer tg-secret" } });
    expect(ok.status).toBe(200);
  });

  describe("row ids when two user ids share their last 8 characters", () => {
    // An unsigned caller picks the tail of their own id: senderId "x<tail>" becomes "web:x<tail>".
    const attacker = `?senderId=x${VICTIM.slice(-8)}`;
    const save = (path: string, body: unknown, headers?: Record<string, string>) =>
      call(path, { method: path.startsWith("/api/places") ? "PUT" : "POST", headers, body });
    const rows = (table: string) =>
      db.sql.prepare(`SELECT * FROM ${table} WHERE user_id = ?`).all(VICTIM) as Array<Record<string, unknown>>;

    it("saved_places", async () => {
      const place = (address: string) => ({ label: "home", address, lat: 1, lon: 2 });
      await save("/api/places", place("victim street"), cookie(VICTIM));
      expect((await save(`/api/places${attacker}`, place("attacker street"))).status).toBe(200);
      expect(rows("saved_places")).toMatchObject([{ address: "victim street" }]);
    });

    it("saved_places keeps one row per label over a row saved under the old id", async () => {
      db.sql
        .prepare("INSERT INTO saved_places (id, user_id, label, address, lat, lon) VALUES (?, ?, 'home', 'old', 0, 0)")
        .run(`pl-home-${VICTIM.slice(-8)}`, VICTIM);
      await save("/api/places", { label: "home", address: "new", lat: 1, lon: 2 }, cookie(VICTIM));
      expect(rows("saved_places")).toMatchObject([{ address: "new" }]);
    });

    it("notification_channels", async () => {
      const hook = (n: number) => ({ provider: "discord_webhook", token: `https://discord.com/api/webhooks/${n}/abc` });
      await save("/api/credentials", hook(1), cookie(VICTIM));
      expect((await save(`/api/credentials${attacker}`, hook(2))).status).toBe(200);
      expect(rows("notification_channels")).toMatchObject([{ target: hook(1).token }]);
    });

    it("oauth_connections", async () => {
      const pat = { provider: "github", token: "t" };
      await save("/api/credentials", pat, cookie(VICTIM));
      expect((await save(`/api/credentials${attacker}`, pat)).status).toBe(200);
    });
  });
});
