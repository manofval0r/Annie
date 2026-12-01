import { describe, expect, it, vi } from "vitest";
import { AnnieUserHub } from "../../src/worker.js";

function makeMockHub() {
  const sent: string[] = [];
  let alarmAt: number | null = null;
  const mockWs = {
    send: vi.fn((m: string) => sent.push(m)),
    close: vi.fn(),
  } as unknown as WebSocket;

  const ctx = {
    acceptWebSocket: vi.fn(),
    getWebSockets: () => [mockWs],
    storage: {
      getAlarm: vi.fn(async () => alarmAt),
      setAlarm: vi.fn(async (t: number) => {
        alarmAt = t;
      }),
    },
  };
  const hub = new AnnieUserHub(ctx, {} as never);
  return { hub, sent, ctx, getAlarmAt: () => alarmAt };
}

describe("Round 22: AnnieUserHub SQLite Durable Object (WebSocket + Exact Alarms)", () => {
  it("broadcasts realtime payloads to all connected WebSockets", async () => {
    const { hub, sent } = makeMockHub();
    const res = await hub.fetch(
      new Request("https://hub/broadcast", {
        method: "POST",
        body: JSON.stringify({ type: "chat_update", runId: "r-1234" }),
      })
    );
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0])).toEqual({ type: "chat_update", runId: "r-1234" });
  });

  it("schedules exact-second alarms and preserves the soonest upcoming alarm", async () => {
    const { hub, getAlarmAt } = makeMockHub();
    const t2 = Date.now() + 120_000;
    const t1 = Date.now() + 30_000;
    const t3 = Date.now() + 300_000;

    await hub.fetch(new Request("https://hub/schedule-alarm", { method: "POST", body: JSON.stringify({ atMs: t2 }) }));
    expect(getAlarmAt()).toBe(t2);

    // Earlier alarm overrides later alarm
    await hub.fetch(new Request("https://hub/schedule-alarm", { method: "POST", body: JSON.stringify({ atMs: t1 }) }));
    expect(getAlarmAt()).toBe(t1);

    // Later alarm does NOT overwrite earlier alarm
    await hub.fetch(new Request("https://hub/schedule-alarm", { method: "POST", body: JSON.stringify({ atMs: t3 }) }));
    expect(getAlarmAt()).toBe(t1);
  });

  it("responds to WebSocket ping frames with pong", async () => {
    const { hub } = makeMockHub();
    const ws = { send: vi.fn(), close: vi.fn() } as unknown as WebSocket;
    await hub.webSocketMessage(ws, "ping");
    expect(ws.send).toHaveBeenCalledWith("pong");
  });
});
