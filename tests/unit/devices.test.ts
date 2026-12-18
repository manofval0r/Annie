import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { signAccessToken } from "../../src/core/app-auth.js";
import { hmacSign, signSessionToken } from "../../src/core/session.js";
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
  return { sql, prepare: (q: string) => stmt(q) };
}

const CHROME = "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";
type Device = { id: string; channel: string; name: string; kind: string; place: string | null; current: boolean; lastActiveAt: string };

function setup() {
  const db = makeD1();
  const env = { DB: db } as never;
  db.sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-a', 'a@example.test', 'A', '2026-01-01')");
  const call = async (path: string, headers: Record<string, string>, method = "GET", body?: unknown) => {
    const req = new Request(`https://annie.test${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    Object.defineProperty(req, "cf", { value: { city: "Lagos", country: "NG", latitude: "6.5244999" } });
    const res = await worker.fetch(req, env);
    return { status: res.status, body: (await res.json().catch(() => null)) as { devices?: Device[] } | null };
  };
  const web = (token = signSessionToken("usr-a")) => ({ cookie: `annie_session=${token}`, "user-agent": CHROME });
  const phone = (sid = "phone-1") => ({ authorization: `Bearer ${signAccessToken("usr-a", Date.now(), sid)}`, "x-annie-device": "Pixel 8" });
  const list = async (h: Record<string, string>) => (await call("/api/devices?sessions=1", h)).body!.devices!;
  return { db, call, web, phone, list };
}

describe("signed-in sessions", () => {
  it("lists the browser and the phone, with name, place and which one is asking", async () => {
    const { call, web, phone, list } = setup();
    const browser = web();
    await call("/api/me", browser);
    const devices = await list(phone());
    expect(devices.map((d) => [d.channel, d.name, d.kind, d.current]).sort()).toEqual([
      ["app", "Pixel 8", "phone", true],
      ["web", "Chrome on Windows", "browser", false],
    ]);
    expect(devices[0].place).toBe("Lagos, Nigeria");
    expect(JSON.stringify(devices)).not.toContain("6.5244999");
    expect(Date.parse(devices[0].lastActiveAt)).toBeGreaterThan(Date.now() - 60_000);
  });

  it("leaves sessions out unless asked, so older apps do not offer to unlink them", async () => {
    const { call, phone } = setup();
    expect((await call("/api/devices", phone())).body!.devices).toEqual([]);
  });

  it("signs another session out, and its token stops working at once", async () => {
    const { call, web, phone, list } = setup();
    const browser = web();
    await call("/api/me", browser);
    const other = (await list(phone())).find((d) => d.channel === "web")!;
    expect((await call(`/api/devices/${other.id}`, phone(), "DELETE")).status).toBe(200);
    expect((await call("/api/me", browser)).status).toBe(401);
    expect((await list(phone())).map((d) => d.channel)).toEqual(["app"]);
  });

  it("refuses to sign out the session that is asking", async () => {
    const { call, phone, list } = setup();
    const [me] = await list(phone());
    expect((await call(`/api/devices/${me.id}`, phone(), "DELETE")).status).toBe(409);
  });

  it("cannot sign out someone else's session", async () => {
    const { db, call, web, phone } = setup();
    db.sql.exec("INSERT INTO users (id, email, name, created_at) VALUES ('usr-b', 'b@example.test', 'B', '2026-01-01')");
    const mine = web();
    await call("/api/me", mine);
    const id = (db.sql.prepare("SELECT id FROM seen_sessions WHERE user_id = 'usr-a'").get() as { id: string }).id;
    const stranger = web(signSessionToken("usr-b"));
    expect((await call(`/api/devices/${id}`, stranger, "DELETE")).status).toBe(404);
    expect((await call("/api/me", mine)).status).toBe(200);
    expect(await call("/api/devices?sessions=1", phone()).then((r) => r.status)).toBe(200);
  });

  it("signs out everywhere else, including cookies made before sessions had ids", async () => {
    const { call, web, phone, list } = setup();
    const payload = Buffer.from(JSON.stringify({ uid: "usr-a", exp: Date.now() + 3600_000 })).toString("base64url");
    const old = web(`${payload}.${hmacSign(payload)}`);
    const browser = web();
    await call("/api/me", browser);
    expect((await call("/api/devices/sign-out-others", phone(), "POST")).status).toBe(200);
    expect((await call("/api/me", browser)).status).toBe(401);
    expect((await call("/api/me", old)).status).toBe(401);
    expect((await list(phone())).map((d) => d.current)).toEqual([true]);
  });

  it("ends the token on web sign out", async () => {
    const { call, web } = setup();
    const browser = web();
    await call("/api/me", browser);
    await call("/auth/logout", browser, "POST");
    expect((await call("/api/me", browser)).status).toBe(401);
  });

  it("stops alerts to a session that is signed out", async () => {
    const { db, call, phone, list } = setup();
    await call("/api/app/push-token", phone("phone-2"), "POST", { token: "fcm-token-of-the-second-phone" });
    const other = (await list(phone())).find((d) => !d.current)!;
    await call(`/api/devices/${other.id}`, phone(), "DELETE");
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM device_tokens").get()).toEqual({ n: 0 });
  });

  it("unlinks a chat that has been used, rather than only marking it", async () => {
    const { db, call, phone, list } = setup();
    await list(phone());
    db.sql.exec("INSERT INTO channel_identities (id, user_id, channel, sender_id, verified_at) VALUES ('ci-1', 'usr-a', 'telegram', '123456789', '2026-01-01')");
    db.sql.exec("INSERT INTO seen_sessions (id, user_id, channel, name, kind, created_at, last_active) VALUES ('ci-1', 'usr-a', 'telegram', 'telegram', 'chat', 1, 1)");
    expect((await call("/api/devices/ci-1", phone(), "DELETE")).status).toBe(200);
    expect(db.sql.prepare("SELECT COUNT(*) AS n FROM channel_identities").get()).toEqual({ n: 0 });
  });
});
