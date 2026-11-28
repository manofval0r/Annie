import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../../src/app.js";
import { runPipeline } from "../../src/core/orchestrator.js";
import { createDb } from "../../src/db/client.js";
import { parseIntentDeterministic } from "../../src/llm/provider.js";

describe("Round 11: FTS5 Memory, chrono-node Dates & Live ICS Feed", () => {
  const tempDirs: string[] = [];
  const makeDir = () => {
    const d = mkdtempSync(join(tmpdir(), "annie-r11-"));
    tempDirs.push(d);
    return d;
  };
  afterEach(() => {
    while (tempDirs.length) rmSync(tempDirs.pop()!, { recursive: true, force: true });
  });

  it("remembers and recalls notes via SQLite FTS5 with strict user isolation", async () => {
    const db = createDb(":memory:");
    const opts = { artifactDir: makeDir(), traceDir: makeDir() };

    const save = await runPipeline(
      db,
      {
        channel: "web",
        senderId: "alice",
        text: "Remember my dentist is Dr. Silva at 555-0192",
        messageId: "m-1",
        timestamp: new Date().toISOString(),
      },
      opts
    );
    expect(save.intent).toBe("remember_note");
    expect(save.reply).toContain("Dr. Silva");

    const recall = await runPipeline(
      db,
      {
        channel: "web",
        senderId: "alice",
        text: "What's my dentist's number?",
        messageId: "m-2",
        timestamp: new Date().toISOString(),
      },
      opts
    );
    expect(recall.intent).toBe("recall_memory");
    expect(recall.reply).toContain("555-0192");

    // Another user must NOT see Alice's memory
    const stranger = await runPipeline(
      db,
      {
        channel: "telegram",
        senderId: "bob",
        text: "What's my dentist's number?",
        messageId: "m-3",
        timestamp: new Date().toISOString(),
      },
      opts
    );
    expect(stranger.intent).toBe("recall_memory");
    expect(stranger.reply).not.toContain("555-0192");
    db.close();
  });

  it("parses natural-language relative and weekday dates with chrono-node", () => {
    const ref = new Date("2026-11-28T10:00:00.000Z"); // Saturday
    const rel = parseIntentDeterministic("Remind me to call mom in 45 minutes", ref);
    expect(rel.intent).toBe("schedule_reminder");
    expect(new Date(String(rel.params.eventAt)).getTime() - ref.getTime()).toBe(45 * 60_000);

    const nextThu = parseIntentDeterministic("Remind me to go to school next Thursday at 3:30pm", ref);
    expect(nextThu.intent).toBe("schedule_reminder");
    const dt = new Date(String(nextThu.params.eventAt));
    expect(dt.getTime()).toBeGreaterThan(ref.getTime());
    expect(nextThu.params.locationLabel).toBe("school");
  });

  it("exposes an RFC 5545 live .ics calendar subscription feed per user token", async () => {
    const db = createDb(":memory:");
    const app = createApp(db, { artifactDir: makeDir(), traceDir: makeDir() });

    await app.request("/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "web",
        senderId: "web-sandbox",
        text: "Remind me to go to school tomorrow at 6pm",
      }),
    });

    const listRes = await app.request("/api/reminders?senderId=web-sandbox");
    expect(listRes.status).toBe(200);
    const listData = (await listRes.json()) as { calendarFeedPath: string; reminders: unknown[] };
    expect(listData.calendarFeedPath).toMatch(/^\/calendar\/[a-f0-9]{32}\.ics$/);
    expect(listData.reminders.length).toBe(1);

    const feedRes = await app.request(listData.calendarFeedPath);
    expect(feedRes.status).toBe(200);
    expect(feedRes.headers.get("content-type")).toContain("text/calendar");
    const ics = await feedRes.text();
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("X-WR-CALNAME:Annie Reminders");
    expect(ics).toContain("BEGIN:VEVENT");

    expect((await app.request("/calendar/invalid.ics")).status).toBe(404);
    expect((await app.request(`/calendar/${"0".repeat(32)}.ics`)).status).toBe(404);
    db.close();
  });

  it("prevents intent hijacking on memory phrases, handles adversarial FTS5 punctuation, and escapes bare CR in ICS", async () => {
    expect(parseIntentDeterministic("Remember my insurance policy is POL-99").intent).toBe("remember_note");
    expect(parseIntentDeterministic("Do you remember my dentist appointment?").intent).toBe("recall_memory");
    expect(parseIntentDeterministic("What's my site traffic?").intent).toBe("pro_analytics");

    const db = createDb(":memory:");
    const opts = { artifactDir: makeDir(), traceDir: makeDir() };
    await runPipeline(
      db,
      { channel: "web", senderId: "u1", text: "Remember José's café is on Rua Augusta", messageId: "m-u1", timestamp: new Date().toISOString() },
      opts
    );
    const hit = await runPipeline(
      db,
      { channel: "web", senderId: "u1", text: 'Recall "café"* OR (1=1) NEAR/5', messageId: "m-u2", timestamp: new Date().toISOString() },
      opts
    );
    expect(hit.intent).toBe("recall_memory");
    expect(hit.reply).toContain("Rua Augusta");

    // Verify bare \r and punctuation are escaped in ICS feed
    const app = createApp(db, opts);
    db.prepare(
      `INSERT INTO reminders (id, user_id, run_id, title, location_label, event_at, notify_at, channel, sender_id, status)
       VALUES ('rem-cr', 'web:web-sandbox', 'r-1', ?, 'Home', ?, ?, 'web', 'web-sandbox', 'scheduled')`
    ).run("Pay bill, now; urgent\rX-INJECTED:1", "2026-12-01T18:00:00.000Z", "2026-12-01T17:30:00.000Z");
    const listRes = await app.request("/api/reminders?senderId=web-sandbox");
    const { calendarFeedPath } = (await listRes.json()) as { calendarFeedPath: string };
    const ics = await (await app.request(calendarFeedPath)).text();
    expect(ics).toContain("SUMMARY:Pay bill\\, now\\; urgent\\nX-INJECTED:1");
    expect(ics.endsWith("\r\n")).toBe(true);
    db.close();
  });
});
