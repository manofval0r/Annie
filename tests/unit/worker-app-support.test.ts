import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signSessionToken } from "../../src/core/session.js";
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

describe("worker: what the app relies on", () => {
  let db: ReturnType<typeof makeD1>;
  let onEvent: (e: { type?: string; runId?: string }) => unknown;

  const as = (uid: string) => ({ cookie: `annie_session=${signSessionToken(uid)}` });
  const call = (path: string, uid: string, body?: unknown) =>
    worker.fetch(
      new Request(`https://annie.test${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { "Content-Type": "application/json", ...as(uid) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      {
        DB: db,
        USER_HUB: {
          idFromName: (n: string) => n,
          get: () => ({
            fetch: async (_url: string, init?: { body?: string }) => {
              await onEvent(JSON.parse(init?.body ?? "{}"));
              return new Response("{}");
            },
          }),
        },
      } as never
    );
  const send = async (uid: string, body: Record<string, unknown>) =>
    (await (await call("/message", uid, body)).json()) as { runId: string; intent: string; status: string; reply: string };
  const count = (table: string) => (db.sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
    db = makeD1();
    onEvent = () => {};
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    db.sql.close();
  });

  it("two people can use the same message ID; one person's retry is ignored", async () => {
    expect((await send("usr-a", { text: "/start", messageId: "m1" })).intent).not.toBe("deduped");
    expect((await send("usr-b", { text: "/start", messageId: "m1" })).intent).not.toBe("deduped");
    expect((await send("usr-a", { text: "/start", messageId: "m1" })).intent).toBe("deduped");
  });

  it("the same message sent twice at once runs once", async () => {
    const both = await Promise.all([1, 2].map(() => send("usr-a", { text: "/start", messageId: "m1" })));
    expect(both.filter((r) => r.intent === "deduped")).toHaveLength(1);
  });

  it("Stop prevents the action from happening", async () => {
    onEvent = (e) => {
      if (e.type === "TOOL_CALL_START") return call(`/kill/${e.runId}`, "usr-a", {});
    };
    const res = await send("usr-a", { text: "Remind me to call mum tomorrow at 6pm" });
    expect(res.status).toBe("killed_by_user");
    expect(count("reminders")).toBe(0);

    onEvent = () => {};
    await send("usr-a", { text: "Remind me to call mum tomorrow at 6pm" });
    expect(count("reminders")).toBe(1);
  });

  it("pressing Stop while the audit log is being written breaks neither", async () => {
    let kill: Promise<Response> | undefined;
    onEvent = (e) => {
      if (e.type === "TOOL_CALL_START") kill = Promise.resolve(call(`/kill/${e.runId}`, "usr-a", {}));
    };
    const { runId } = await send("usr-a", { text: "/start" }).then(() => send("usr-a", { text: "Remind me to call mum tomorrow at 6pm" }));
    expect((await kill!).status).toBe(200);
    expect(await (await call(`/api/runs/${runId}/verify`, "usr-a")).json()).toMatchObject({ valid: true });
  });

  it("the stream names the run first, so it can be stopped, then the step", async () => {
    const text = await (await call("/message?stream=1", "usr-a", { text: "Remind me to call mum tomorrow at 6pm" })).text();
    const events = [...text.matchAll(/^event: (\w+)\ndata: (.*)$/gm)].map((m) => [m[1], JSON.parse(m[2])] as const);
    expect(events[0][0]).toBe("run");
    expect(events[0][1].runId).toMatch(/^r-/);
    expect(events[1]).toEqual(["step", { intent: "schedule_reminder" }]);
    expect(events.at(-1)![0]).toBe("done");
  });

  it("Autopilot lists what is waiting for approval, in words", async () => {
    const now = new Date().toISOString();
    const add = db.sql.prepare("INSERT INTO approvals (id, run_id, user_id, action, amount_usd, used, created_at) VALUES (?, 'r', ?, ?, 0, ?, ?)");
    add.run("apr-mail", "usr-a", "send_gmail_reply", 0, now);
    add.run("apr-book", "usr-a", "confirm_cinema_booking", 0, now);
    add.run("apr-used", "usr-a", "send_gmail_reply", 1, now);
    add.run("apr-other", "usr-b", "send_gmail_reply", 0, now);
    db.sql
      .prepare("INSERT INTO memories (user_id, category, content, created_at) VALUES ('usr-a', 'pending_email:apr-mail', ?, ?)")
      .run(JSON.stringify({ to: "bo@example.com", subject: "Lease", body: "Hi" }), now);
    db.sql
      .prepare(
        "INSERT INTO a2a_bookings (id, user_id, run_id, approval_id, agent_url, venue_type, venue_name, slot_label, seats_or_party, transcript_json, created_at) VALUES ('b1', 'usr-a', 'r', 'apr-book', '', 'cinema', 'Nova', '8pm', 'E4', '[]', ?)"
      )
      .run(now);
    const { pendingApprovals } = (await (await call("/api/autopilot", "usr-a")).json()) as {
      pendingApprovals: Array<{ id: string; summary: string }>;
    };
    expect(Object.fromEntries(pendingApprovals.map((p) => [p.id, p.summary]))).toEqual({
      "apr-mail": "Send email to bo@example.com: Lease",
      "apr-book": "Book Nova, 8pm (E4)",
    });
  });

  it("a chat that sends no time zone uses the one saved for that person", async () => {
    await send("usr-a", { text: "Remind me to call mum tomorrow at 6pm", timeZone: "Africa/Lagos" });
    db.sql.prepare("INSERT INTO user_preferences (user_id, timezone, updated_at) VALUES ('usr-b', 'Africa/Lagos', '')").run();
    await send("usr-b", { text: "Remind me to call mum tomorrow at 6pm" });
    await send("usr-c", { text: "Remind me to call mum tomorrow at 6pm" });
    const hours = db.sql.prepare("SELECT substr(event_at, 12, 5) AS h FROM reminders ORDER BY user_id").all();
    expect(hours.map((r) => (r as { h: string }).h)).toEqual(["17:00", "17:00", "18:00"]);
  });

  it("approving twice at once acts once", async () => {
    db.sql
      .prepare("INSERT INTO approvals (id, run_id, user_id, action, amount_usd, used, created_at) VALUES ('apr-abc123', 'r', 'usr-a', 'other', 0, 0, ?)")
      .run(new Date().toISOString());
    const both = await Promise.all([1, 2].map(() => send("usr-a", { text: "YES apr-abc123" })));
    expect(both.filter((r) => /already used/.test(r.reply))).toHaveLength(1);
  });
});
