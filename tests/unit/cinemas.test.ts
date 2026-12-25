import { describe, expect, it } from "vitest";
import { isDemoAgentUrl, parseCinemaRegistry, pickCinema } from "../../src/tools/cinemas.js";
import { runA2ANegotiation } from "../../src/tools/a2a.js";

const REGISTRY = JSON.stringify([
  { id: "alpha", name: "Alpha Cinemas", kind: "agent", agentUrl: "https://agent.alpha.example/a2a", aliases: ["alpha"], default: true },
  { id: "beta", name: "Beta Screens", kind: "website", siteUrl: "https://beta.example", aliases: ["beta", "beta screens"] },
]);

describe("cinema registry", () => {
  it("parses valid agent and website cinemas", () => {
    const list = parseCinemaRegistry(REGISTRY);
    expect(list.map((c) => c.id)).toEqual(["alpha", "beta"]);
    expect(list[0].kind).toBe("agent");
    expect(list[1].kind).toBe("website");
  });

  it("returns an empty list for missing or broken input", () => {
    expect(parseCinemaRegistry(undefined)).toEqual([]);
    expect(parseCinemaRegistry("")).toEqual([]);
    expect(parseCinemaRegistry("not json")).toEqual([]);
    expect(parseCinemaRegistry('{"id":"x"}')).toEqual([]);
  });

  it("drops entries with unsafe or missing urls", () => {
    const raw = JSON.stringify([
      { id: "a", name: "A", kind: "agent", agentUrl: "http://plain.example/a2a" },
      { id: "b", name: "B", kind: "agent", agentUrl: "https://127.0.0.1/a2a" },
      { id: "c", name: "C", kind: "website", siteUrl: "https://10.0.0.5" },
      { id: "d", name: "D", kind: "website" },
      { id: "e", name: "E", kind: "agent", agentUrl: "https://ok.example/a2a" },
    ]);
    expect(parseCinemaRegistry(raw).map((c) => c.id)).toEqual(["e"]);
  });

  it("keeps at most one default", () => {
    const raw = JSON.stringify([
      { id: "a", name: "A", kind: "agent", agentUrl: "https://a.example/a2a", default: true },
      { id: "b", name: "B", kind: "agent", agentUrl: "https://b.example/a2a", default: true },
    ]);
    expect(parseCinemaRegistry(raw).filter((c) => c.default).map((c) => c.id)).toEqual(["a"]);
  });
});

describe("pickCinema", () => {
  const list = parseCinemaRegistry(REGISTRY);

  it("matches a named cinema by alias", () => {
    const p = pickCinema("Book 2 tickets at Beta Screens tonight", list);
    expect(p.cinema?.id).toBe("beta");
    expect(p.viaDefault).toBe(false);
  });

  it("does not match inside another word", () => {
    const p = pickCinema("a alphabet soup movie night", list);
    expect(p.cinema?.id).toBe("alpha");
    expect(p.viaDefault).toBe(true);
  });

  it("falls back to the default when no cinema is named", () => {
    const p = pickCinema("two tickets for Dune tonight", list);
    expect(p.cinema?.id).toBe("alpha");
    expect(p.viaDefault).toBe(true);
  });

  it("returns nothing when the list is empty", () => {
    expect(pickCinema("two tickets for Dune", []).cinema).toBeUndefined();
  });
});

describe("built-in demo agents are never real bookings", () => {
  it("recognises the demo agent urls", () => {
    expect(isDemoAgentUrl("https://annie-agent.example.workers.dev/a2a/cinema")).toBe(true);
    expect(isDemoAgentUrl("https://annie-agent.example.workers.dev/a2a/restaurant")).toBe(true);
    expect(isDemoAgentUrl("https://agent.alpha.example/a2a")).toBe(false);
  });

  it("marks cinema and restaurant negotiation results as simulated", async () => {
    const cinema = await runA2ANegotiation({ prompt: "hold 2 tickets for Dune tonight", origin: "https://w.example" });
    const table = await runA2ANegotiation({ prompt: "table for 2 at Osteria tonight", origin: "https://w.example" });
    expect(cinema.simulated).toBe(true);
    expect(table.simulated).toBe(true);
    expect(isDemoAgentUrl(cinema.agentUrl)).toBe(true);
    expect(isDemoAgentUrl(table.agentUrl)).toBe(true);
  });
});
