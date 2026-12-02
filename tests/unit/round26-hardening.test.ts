import { describe, expect, it } from "vitest";
import {
  computeNextRun,
  extractJsonPath,
  isValidDiscordWebhookUrl,
} from "../../src/tools/automations.js";
import {
  transitionProposalConsent,
  validatePeerEndpoint,
} from "../../src/tools/peer-a2a.js";

describe("Round 26: Adversarial Hardening & Security Invariants", () => {
  it("blocks SSRF targets on Discord webhooks and Peer A2A endpoints", () => {
    const hostileWebhooks = [
      "http://discord.com/api/webhooks/1/abc",
      "https://169.254.169.254/api/webhooks/1/abc",
      "https://127.0.0.1/api/webhooks/1/abc",
      "https://discord.com.evil.tld/api/webhooks/1/abc",
      "javascript:alert(1)",
    ];
    for (const u of hostileWebhooks) {
      expect(isValidDiscordWebhookUrl(u)).toBe(false);
    }

    const hostilePeers = [
      "http://localhost:8787/a2a/peer/x",
      "https://10.0.0.1/a2a/peer/x",
      "https://169.254.169.254/latest/meta-data",
      "file:///etc/passwd",
    ];
    for (const p of hostilePeers) {
      expect(validatePeerEndpoint(p).ok).toBe(false);
    }
  });

  it("clamps runaway or negative interval schedules to safe minimums (5m normal, 60m agent_task)", () => {
    const nowMs = Date.parse("2026-12-02T10:00:00.000Z");
    const stdNext = computeNextRun({ type: "interval", everyMinutes: -10, anchorAt: "2026-12-02T10:00:00.000Z" }, "UTC", nowMs);
    expect(Date.parse(stdNext!) - nowMs).toBeGreaterThanOrEqual(5 * 60_000);

    const agentNext = computeNextRun(
      { type: "interval", everyMinutes: 0, anchorAt: "2026-12-02T10:00:00.000Z" },
      "UTC",
      nowMs,
      { isAgentTask: true }
    );
    expect(Date.parse(agentNext!) - nowMs).toBeGreaterThanOrEqual(60 * 60_000);
  });

  it("blocks prototype pollution paths in declarative JSON predicate extraction", () => {
    const obj = { a: { b: 42 } };
    expect(extractJsonPath(obj, "__proto__.isAdmin")).toBeUndefined();
    expect(extractJsonPath(obj, "a.constructor.prototype")).toBeUndefined();
    expect(extractJsonPath(obj, "prototype.polluted")).toBeUndefined();
    expect(extractJsonPath(obj, "a.b")).toBe(42);
  });

  it("locks terminal dual-consent proposal states (declined/confirmed cannot be flipped)", () => {
    const declined = transitionProposalConsent(
      { hostStatus: "approved", guestStatus: "declined", state: "declined" },
      "guest",
      "approved"
    );
    expect(declined.state).toBe("declined");

    const confirmed = transitionProposalConsent(
      { hostStatus: "approved", guestStatus: "approved", state: "confirmed" },
      "host",
      "declined"
    );
    expect(confirmed.state).toBe("confirmed");
  });
});
