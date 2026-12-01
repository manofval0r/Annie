import { describe, expect, it } from "vitest";
import {
  computeFreeWindows,
  findMutualSlot,
  signPeerRequest,
  transitionProposalConsent,
  validatePeerEndpoint,
  verifyPeerSignature,
} from "../../src/tools/peer-a2a.js";
import { parseIntent } from "../../src/llm/provider.js";

describe("Round 25: Personal-to-Personal A2A v1.0", () => {
  it("strips all private metadata and returns only free start/end windows", () => {
    const busy = [
      {
        start: "2026-12-05T10:00:00.000Z",
        end: "2026-12-05T12:00:00.000Z",
        title: "Confidential Doctor Appointment",
        attendees: ["dr@clinic.org"],
      },
    ];
    const free = computeFreeWindows(busy, "2026-12-05T08:00:00.000Z", "2026-12-05T16:00:00.000Z", 90);
    expect(free).toEqual([
      { start: "2026-12-05T08:00:00.000Z", end: "2026-12-05T10:00:00.000Z" },
      { start: "2026-12-05T12:00:00.000Z", end: "2026-12-05T16:00:00.000Z" },
    ]);
    expect(JSON.stringify(free)).not.toContain("Confidential");
    expect(JSON.stringify(free)).not.toContain("clinic");
  });

  it("finds earliest mutual 2-hour slot across host and guest free windows", () => {
    const hostFree = [
      { start: "2026-12-05T09:00:00.000Z", end: "2026-12-05T11:00:00.000Z" },
      { start: "2026-12-05T15:00:00.000Z", end: "2026-12-05T20:00:00.000Z" },
    ];
    const guestFree = [
      { start: "2026-12-05T10:30:00.000Z", end: "2026-12-05T12:00:00.000Z" },
      { start: "2026-12-05T16:00:00.000Z", end: "2026-12-05T19:00:00.000Z" },
    ];
    const mutual = findMutualSlot(hostFree, guestFree, 120);
    expect(mutual).toEqual({
      start: "2026-12-05T16:00:00.000Z",
      end: "2026-12-05T18:00:00.000Z",
    });
  });

  it("enforces dual consent: stays waiting_for_authorization until BOTH approve, declines if either rejects", () => {
    const init = { hostStatus: "pending" as const, guestStatus: "pending" as const, state: "waiting_for_authorization" as const };
    const hostOnly = transitionProposalConsent(init, "host", "approved");
    expect(hostOnly.state).toBe("waiting_for_authorization");
    expect(hostOnly.hostStatus).toBe("approved");
    expect(hostOnly.guestStatus).toBe("pending");

    const both = transitionProposalConsent(hostOnly, "guest", "approved");
    expect(both.state).toBe("confirmed");

    const rejected = transitionProposalConsent(hostOnly, "guest", "declined");
    expect(rejected.state).toBe("declined");
  });

  it("signs and verifies peer HMAC-SHA256 payloads and rejects tampering or SSRF endpoints", async () => {
    const secret = "test-peer-secret-12345";
    const body = JSON.stringify({ skill: "check_availability" });
    const sig = await signPeerRequest(secret, body);
    expect(await verifyPeerSignature(secret, body, sig)).toBe(true);
    expect(await verifyPeerSignature(secret, body + "!", sig)).toBe(false);
    expect(await verifyPeerSignature("wrong-secret", body, sig)).toBe(false);

    expect(validatePeerEndpoint("https://annie-agent.drawr-edge.workers.dev/a2a/peer/tunde-1a2b").ok).toBe(true);
    expect(validatePeerEndpoint("http://127.0.0.1:8787/a2a/peer/x").ok).toBe(false);
    expect(validatePeerEndpoint("https://169.254.169.254/latest/meta-data").ok).toBe(false);
  });

  it("routes friend-Annie coordination prompts to peer_coordinate", async () => {
    const r1 = await parseIntent(
      "Ask my friend's Annie when he will be available and book two tickets for us and confirm with me"
    );
    expect(r1.intent).toBe("peer_coordinate");

    const r2 = await parseIntent("Talk to Tunde's Annie to find a weekend slot");
    expect(r2.intent).toBe("peer_coordinate");
  });
});
