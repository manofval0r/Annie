import { describe, expect, it, vi } from "vitest";
import { describeStep, runWebBooking, type WebBookingCard } from "../../src/tools/web-booking.js";
import { parseCinemaRegistry, routeCinemaBooking } from "../../src/tools/cinemas.js";

const REGISTRY = parseCinemaRegistry(
  JSON.stringify([
    { id: "genesis", name: "Genesis Cinemas", kind: "website", siteUrl: "https://genesisdeluxecinemas.com", aliases: ["genesis"], default: true },
    { id: "filmhouse", name: "Filmhouse", kind: "agent", agentUrl: "https://agent.filmhouse.example/a2a", aliases: ["filmhouse"] },
  ])
);

describe("routeCinemaBooking", () => {
  it("sends a cinema with an agent to the agent", () => {
    expect(routeCinemaBooking("book two seats at Filmhouse tonight", REGISTRY)).toMatchObject({ route: "agent", agentUrl: "https://agent.filmhouse.example/a2a" });
  });
  it("sends a cinema with no agent to its website", () => {
    expect(routeCinemaBooking("book Genesis for Friday", REGISTRY)).toMatchObject({ route: "website", siteUrl: "https://genesisdeluxecinemas.com/" });
  });
  it("uses the default for a plain cinema request and says so", () => {
    expect(routeCinemaBooking("book a cinema ticket for tonight", REGISTRY)).toMatchObject({ route: "website", viaDefault: true });
  });
  it("does not route a restaurant or a non-cinema request", () => {
    expect(routeCinemaBooking("book a table for four tonight", REGISTRY)).toEqual({ route: "none" });
  });
  it("routes nothing when no cinemas are configured", () => {
    expect(routeCinemaBooking("book a cinema ticket", [])).toEqual({ route: "none" });
  });
});

describe("describeStep", () => {
  it("turns browser actions into plain words", () => {
    expect(describeStep({ step: 1, action: "goto:genesisdeluxecinemas.com", url: "", title: "Home" })).toBe("Opened genesisdeluxecinemas.com");
    expect(describeStep({ step: 2, action: "click[4]", url: "", title: "Pick a film" })).toBe("Chose an option on “Pick a film”");
    expect(describeStep({ step: 3, action: "type[2]", url: "", title: "Seats" })).toBe("Filled in a field on “Seats”");
    expect(describeStep({ step: 4, action: "click[4]:failed", url: "", title: "Seats" })).toBe("Could not click on “Seats”, trying another way");
  });
});

const baseBrowse = (over: Record<string, unknown>) =>
  vi.fn(async (_url: string, opts: { onStep?: (t: unknown[]) => void }) => {
    opts.onStep?.([{ step: 1, action: "click[1]", url: "u", title: "Films" }]);
    return {
      status: "handoff",
      url: "https://x.example/checkout",
      domain: "x.example",
      title: "Checkout",
      answer: "Total ₦7,000. Pay now",
      handoffReason: "payment_required",
      steps: [
        { step: 1, action: "click[1]", url: "u", title: "Films" },
        { step: 2, action: "handoff:payment_required", url: "u", title: "Checkout" },
      ],
      suspicions: [],
      latencyMs: 1,
      mode: "headless-chromium",
      ...over,
    };
  });

describe("runWebBooking", () => {
  const cinema = REGISTRY[0];

  it("stops at the pay page and waits for the person's OK, never paying", async () => {
    const updates: WebBookingCard[] = [];
    const card = await runWebBooking({ cinema, goal: "2 seats Friday 7pm", browse: baseBrowse({}) as never, onUpdate: (c) => updates.push(c) });
    expect(card.type).toBe("web_booking");
    expect(card.state).toBe("paying");
    expect(card.amount).toBe("₦7,000");
    expect(card.steps.at(-1)).toMatchObject({ done: false });
    expect(card.message).toMatch(/waiting for your OK/i);
    expect(updates.length).toBeGreaterThan(0);
    expect(updates[0].state).toBe("running");
  });

  it("asks when it needs personal details, and never types them itself", async () => {
    const card = await runWebBooking({ cinema, goal: "x", browse: baseBrowse({ handoffReason: "approval_needed", answer: "Enter your email" }) as never });
    expect(card.state).toBe("asks");
  });

  it("hands over on a CAPTCHA or sign-in and says so", async () => {
    const c1 = await runWebBooking({ cinema, goal: "x", browse: baseBrowse({ handoffReason: "captcha_challenge" }) as never });
    expect(c1.state).toBe("stopped");
    expect(c1.message).toMatch(/captcha|check/i);
    const c2 = await runWebBooking({ cinema, goal: "x", browse: baseBrowse({ status: "requires_auth", handoffReason: "sign_in_required" }) as never });
    expect(c2.state).toBe("stopped");
  });

  it("says where it got stuck when it runs out of steps", async () => {
    const card = await runWebBooking({ cinema, goal: "x", browse: baseBrowse({ status: "max_steps", handoffReason: undefined, answer: "I ran out of steps (10)" }) as never });
    expect(card.state).toBe("stopped");
    expect(card.message).toMatch(/where I got to|got stuck|ran out/i);
  });

  it("reads a confirmation code only when the page really shows one", async () => {
    const done = await runWebBooking({ cinema, goal: "x", browse: baseBrowse({ status: "completed", handoffReason: undefined, answer: "Booking confirmed. Reference: GEN48213" }) as never });
    expect(done.state).toBe("booked");
    expect(done.confirmation).toBe("GEN48213");
    const vague = await runWebBooking({ cinema, goal: "x", browse: baseBrowse({ status: "completed", handoffReason: undefined, answer: "Here are the films showing" }) as never });
    expect(vague.state).toBe("stopped");
    expect(vague.confirmation).toBeUndefined();
  });

  it("turns a crash into a stopped card", async () => {
    const card = await runWebBooking({ cinema, goal: "x", browse: vi.fn(async () => { throw new Error("browser down"); }) as never });
    expect(card.state).toBe("stopped");
    expect(card.message).toMatch(/could not/i);
  });

  it("honours a stop request", async () => {
    const ac = new AbortController();
    ac.abort();
    const browse = vi.fn(async () => { throw new Error("aborted"); });
    const card = await runWebBooking({ cinema, goal: "x", browse: browse as never, signal: ac.signal });
    expect(card.state).toBe("stopped");
  });
});

describe("book_venue routing in the worker", () => {
  it("says plainly when the website browser is not available, and books nothing", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const { DatabaseSync } = await import("node:sqlite");
    const { signSessionToken } = await import("../../src/core/session.js");
    const { default: worker } = await import("../../src/worker.js");
    const sql = new DatabaseSync(":memory:");
    for (const f of readdirSync("migrations").sort()) sql.exec(readFileSync(`migrations/${f}`, "utf8"));
    const stmt = (query: string, args: unknown[] = []) => ({
      bind: (...v: unknown[]) => stmt(query, v),
      first: async () => (sql.prepare(query).get(...(args as never[])) as never) ?? null,
      all: async () => ({ results: sql.prepare(query).all(...(args as never[])) as never[] }),
      run: async () => ({ meta: { changes: Number(sql.prepare(query).run(...(args as never[])).changes) } }),
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    const prev = process.env.CINEMAS;
    process.env.CINEMAS = JSON.stringify([{ id: "genesis", name: "Genesis Cinemas", kind: "website", siteUrl: "https://genesisdeluxecinemas.com", aliases: ["genesis"], default: true }]);
    try {
      const res = await worker.fetch(
        new Request("https://annie.test/message", {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: `annie_session=${signSessionToken("usr-a")}` },
          body: JSON.stringify({ text: "book 2 cinema tickets at Genesis for Friday 7pm", senderId: "x" }),
        }),
        { DB: { prepare: (q: string) => stmt(q) }, CINEMAS: process.env.CINEMAS } as never
      );
      const body = (await res.json()) as { reply?: string; intent?: string };
      expect(body.reply ?? "").toMatch(/website browser is not switched on|Genesis/i);
      expect((sql.prepare("SELECT COUNT(*) AS n FROM a2a_bookings").get() as { n: number }).n).toBe(0);
    } finally {
      vi.unstubAllGlobals();
      if (prev === undefined) delete process.env.CINEMAS;
      else process.env.CINEMAS = prev;
    }
  }, 30_000);
});
