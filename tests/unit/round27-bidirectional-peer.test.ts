import { describe, expect, it } from "vitest";
import { compileAutomationFromText, isValidDiscordWebhookUrl } from "../../src/tools/automations.js";
import { signPeerRequest, transitionProposalConsent, verifyPeerSignature } from "../../src/tools/peer-a2a.js";

describe("Round 27: Bidirectional Peer A2A Callback & Discord Webhook Auto-Save", () => {
  it("supports guest-first or host-first dual consent transitions cleanly", () => {
    const start = {
      hostStatus: "pending" as const,
      guestStatus: "pending" as const,
      state: "waiting_for_authorization" as const,
    };

    // Guest approves first (sends peer_decision callback to Host)
    const guestFirst = transitionProposalConsent(start, "guest", "approved");
    expect(guestFirst.state).toBe("waiting_for_authorization");
    expect(guestFirst.guestStatus).toBe("approved");
    expect(guestFirst.hostStatus).toBe("pending");

    // Host approves second -> confirmed & dual calendar commit unlocks
    const bothConfirmed = transitionProposalConsent(guestFirst, "host", "approved");
    expect(bothConfirmed.state).toBe("confirmed");
  });

  it("signs and verifies peer_decision JSON-RPC callback payloads", async () => {
    const secret = "host-callback-secret-999";
    const body = JSON.stringify({
      jsonrpc: "2.0",
      id: "dec-1",
      method: "tasks/send",
      params: { skill: "peer_decision", proposalId: "prop-abc", decision: "approved" },
    });
    const sig = await signPeerRequest(secret, body);
    expect(await verifyPeerSignature(secret, body, sig)).toBe(true);
    expect(await verifyPeerSignature(secret, body.replace("approved", "declined"), sig)).toBe(false);
  });

  it("extracts valid Discord webhook URLs inside public holiday automation prompts", () => {
    const webhook = "https://discord.com/api/webhooks/123456789012345678/AbCdEfGhIjKlMnOpQrStUvWxYz";
    const spec = compileAutomationFromText(
      `Send a simple greeting to the team every public holiday on Discord ${webhook}`
    );
    expect(spec).not.toBeNull();
    expect(spec?.action.type).toBe("send_message");
    if (spec?.action.type === "send_message") {
      expect(spec.action.channel).toBe("discord_webhook");
      expect(spec.action.target).toBe(webhook);
      expect(isValidDiscordWebhookUrl(spec.action.target)).toBe(true);
    }
  });
});
