import { describe, it, expect, afterEach, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../../src/app.js";
import { createDb } from "../../src/db/client.js";

describe("Hono HTTP API, Sandbox, Artifacts & Proactive Tick", () => {
  const tempDirs: string[] = [];
  const makeDir = () => {
    const d = mkdtempSync(join(tmpdir(), "annie-api-"));
    tempDirs.push(d);
    return d;
  };
  afterEach(() => {
    while (tempDirs.length) rmSync(tempDirs.pop()!, { recursive: true, force: true });
  });

  it("runs sandbox -> reminder -> .ics download -> proactive T-30m tick end-to-end", async () => {
    const db = createDb(":memory:");
    const alerts: Array<{ body: string }> = [];
    const app = createApp(db, {
      artifactDir: makeDir(),
      traceDir: makeDir(),
      heartbeatDeps: {
        getRouteEta: async () => ({
          durationMinutes: 16,
          distanceKm: 2.1,
          mapsUrl: "https://www.openstreetmap.org/directions?from=38.71,-9.13&to=38.73,-9.14",
        }),
        getWeather: async () => ({ tempC: 19, rainProbability: 60, summary: "light rain" }),
        notify: async (p) => {
          alerts.push({ body: p.body });
        },
      },
    });

    const sbRes = await app.request("/api/sandbox", { method: "POST" });
    expect(sbRes.status).toBe(200);
    const sb = (await sbRes.json()) as { userId: string; linkCode: string };
    expect(sb.userId).toBe("usr-sandbox");
    expect(sb.linkCode).toMatch(/^LINK-\d{6}$/);

    const msgRes = await app.request("/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "web",
        senderId: "web-sandbox",
        text: "Remind me to go to school Tuesday 6pm",
      }),
    });
    expect(msgRes.status).toBe(200);
    const run = (await msgRes.json()) as { status: string; reminderId: string; runId: string };
    expect(run.status).toBe("completed");
    expect(run.reminderId).toMatch(/^rem-/);

    // Download generated .ics
    const icsRes = await app.request(`/artifacts/${run.reminderId}.ics`);
    expect(icsRes.status).toBe(200);
    expect(await icsRes.text()).toContain("BEGIN:VCALENDAR");

    // Path traversal attempt is blocked
    const badRes = await app.request("/artifacts/..%2F..%2Fpackage.json");
    expect(badRes.status).toBe(400);

    // Fast-forward T-30m heartbeat tick
    const tickRes = await app.request("/api/debug/tick", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(tickRes.status).toBe(200);
    const tick = (await tickRes.json()) as { processed: number; alerts: Array<{ body: string }> };
    expect(tick.processed).toBe(1);
    expect(alerts[0].body).toContain("directions");

    // Kill switch rejects cross-user caller, accepts owner
    const killDenied = await app.request(`/kill/${run.runId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: "telegram", senderId: "stranger" }),
    });
    expect(killDenied.status).toBe(404);

    const killOk = await app.request(`/kill/${run.runId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: "web", senderId: "web-sandbox" }),
    });
    expect(killOk.status).toBe(200);

    // Live audit events + hash-chain verification endpoints (owner-scoped)
    const evRes = await app.request("/api/events?senderId=web-sandbox");
    expect(evRes.status).toBe(200);
    const evData = (await evRes.json()) as { events: Array<{ runId: string; hash: string }> };
    expect(evData.events.length).toBeGreaterThan(0);

    const evStranger = await app.request("/api/events?senderId=stranger");
    expect(evStranger.status).toBe(200);
    expect(((await evStranger.json()) as { events: unknown[] }).events).toEqual([]);

    const verOk = await app.request(`/api/runs/${run.runId}/verify?senderId=web-sandbox`);
    expect(verOk.status).toBe(200);
    expect(((await verOk.json()) as { valid: boolean }).valid).toBe(true);

    const verDenied = await app.request(`/api/runs/${run.runId}/verify?senderId=stranger`);
    expect(verDenied.status).toBe(404);
    db.close();
  });

  it("never resolves an unsigned HTTP caller to a linked user", async () => {
    const db = createDb(":memory:");
    const app = createApp(db, { artifactDir: makeDir(), traceDir: makeDir() });
    const VICTIM = "usr-g-victim000001";
    const link = db.prepare("INSERT INTO channel_identities (id, channel, sender_id, user_id, verified_at) VALUES (?, ?, ?, ?, ?)");
    for (const [channel, sender] of [["telegram", "555"], ["web", "victim-web"]]) {
      link.run(`ci-${sender}`, channel, sender, VICTIM, new Date().toISOString());
    }
    const post = (path: string, body: unknown) =>
      app.request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const owner = (runId: string) =>
      (db.prepare("SELECT user_id FROM runs WHERE id = ?").get(runId) as { user_id: string }).user_id;

    for (const who of [{ channel: "telegram", senderId: "555" }, { senderId: "victim-web" }]) {
      const res = await post("/message", { ...who, text: "/start" });
      expect(owner(((await res.json()) as { runId: string }).runId)).not.toBe(VICTIM);
    }

    db.prepare(
      "INSERT INTO runs (id, user_id, channel, sender_id, intent, status, estimated_cost_usd, created_at) VALUES ('r-victim', ?, 'telegram', '555', 'help', 'running', 0, ?)"
    ).run(VICTIM, new Date().toISOString());
    for (const body of [{ channel: "telegram", senderId: "555" }, { senderId: "victim-web" }]) {
      expect((await post("/kill/r-victim", body)).status).toBe(404);
    }

    const q = "?senderId=victim-web";
    for (const path of ["/api/devices", "/api/reminders", "/api/connections", "/api/events"]) {
      expect(((await (await app.request(path + q)).json()) as { userId: string }).userId).toBe("web:victim-web");
    }
    expect((await app.request(`/api/runs/r-victim/verify${q}`)).status).toBe(404);
    expect((await app.request(`/api/devices/ci-555${q}`, { method: "DELETE" })).status).toBe(404);
    const code = await post("/api/link-code", { senderId: "victim-web" });
    expect(((await code.json()) as { userId: string }).userId).toBe("web:victim-web");
    db.close();
  });

  it("POST /api/debug/tick only runs and returns the HTTP caller's own reminders", async () => {
    const db = createDb(":memory:");
    const app = createApp(db, {
      artifactDir: makeDir(),
      traceDir: makeDir(),
      heartbeatDeps: { getRouteEta: async () => null, getWeather: async () => null, notify: async () => {} },
    });
    const due = new Date().toISOString();
    const remind = db.prepare(
      "INSERT INTO reminders (id, user_id, run_id, title, event_at, notify_at, channel, sender_id) VALUES (?, ?, ?, ?, ?, ?, 'web', 'x')"
    );
    remind.run("victim", "usr-g-victim000001", "run-v", "title-victim", due, due);
    remind.run("own", "web:web-sandbox", "run-o", "title-own", due, due);

    const res = await app.request("/api/debug/tick", { method: "POST" });
    const tick = (await res.json()) as { processed: number; alerts: Array<{ body: string }> };
    expect(tick.processed).toBe(1);
    expect(tick.alerts.map((a) => a.body).join()).toContain("title-own");
    expect(JSON.stringify(tick)).not.toContain("title-victim");
    expect(db.prepare("SELECT status FROM reminders WHERE id = 'victim'").get()).toMatchObject({ status: "scheduled" });
    db.close();
  });

  it("GET /monitor streams only the caller's own activity", async () => {
    const db = createDb(":memory:");
    const app = createApp(db, { artifactDir: makeDir(), traceDir: makeDir() });
    const stop = new AbortController();
    const res = await app.request("/monitor", { signal: stop.signal });
    const reader = res.body!.getReader();
    const say = (senderId: string) =>
      app.request("/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senderId, text: "help" }),
      });
    let seen = "";
    try {
      const other = (await (await say("someone-else")).json()) as { runId: string };
      const own = (await (await say("web-sandbox")).json()) as { runId: string };
      while (!seen.includes(own.runId)) seen += new TextDecoder().decode((await reader.read()).value);
      expect(other.runId).toBeTruthy();
      expect(seen).not.toContain(other.runId);
    } finally {
      stop.abort();
      await reader.cancel().catch(() => {});
      db.close();
    }
  });

  it("POST /api/voice-escalate dials a number only with the operator secret", async () => {
    const dial = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", dial);
    vi.stubEnv("TELNYX_API_KEY", "key");
    vi.stubEnv("TELNYX_FROM_NUMBER", "+15550000000");
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "op-secret");
    const db = createDb(":memory:");
    const app = createApp(db, { artifactDir: makeDir(), traceDir: makeDir() });
    const escalate = (body: unknown, headers: Record<string, string> = {}) =>
      app.request("/api/voice-escalate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
    const call = { toNumber: "+15551234567", message: "hi" };
    try {
      expect((await escalate(call)).status).toBe(401);
      expect((await escalate(call, { authorization: "Bearer wrong-one" })).status).toBe(401);
      expect((await escalate({ message: "hi" })).status).toBe(200);
      expect(dial).not.toHaveBeenCalled();
      expect((await escalate(call, { authorization: "Bearer op-secret" })).status).toBe(200);
      expect(dial).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      db.close();
    }
  });

  it("serves valid built assets and blocks traversal or invalid extensions", async () => {
    const db = createDb(":memory:");
    const pubDir = makeDir();
    mkdirSync(join(pubDir, "assets"), { recursive: true });
    writeFileSync(join(pubDir, "assets", "index-abc123.js"), "console.log('ok');");
    const app = createApp(db, { publicDir: pubDir, artifactDir: makeDir(), traceDir: makeDir() });

    const ok = await app.request("/assets/index-abc123.js");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toContain("application/javascript");

    expect((await app.request("/assets/..%2Fpackage.json")).status).toBe(404);
    expect((await app.request("/assets/..%2F..%2Findex.js")).status).toBe(404);
    expect((await app.request("/assets/secret.env")).status).toBe(404);
    expect((await app.request("/assets/nested.dot.js")).status).toBe(404);
    db.close();
  });
});
