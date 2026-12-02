import { describe, expect, it } from "vitest";
import { buildPeerInviteUrl, parsePeerInviteUrl } from "../../src/tools/peer-a2a.js";

describe("Round 32: Peer QR Invite Links, SSRF Guard & History", () => {
  it("builds and parses 1-tap / QR-scannable Peer Invite URLs cleanly", () => {
    const url = buildPeerInviteUrl("https://anny-bre.pages.dev", {
      handle: "tunde-a1b2",
      endpoint: "https://annie-agent.drawr-edge.workers.dev/a2a/peer/tunde-a1b2",
      secret: "0123456789abcdef0123456789abcdef01234567",
      name: "Tunde",
    });
    expect(url).toContain("https://anny-bre.pages.dev/?");
    expect(url).toContain("pair_h=tunde-a1b2");

    const parsed = parsePeerInviteUrl(url);
    expect(parsed).toEqual({
      friendName: "Tunde",
      peerHandle: "tunde-a1b2",
      peerEndpoint: "https://annie-agent.drawr-edge.workers.dev/a2a/peer/tunde-a1b2",
      sharedSecret: "0123456789abcdef0123456789abcdef01234567",
    });
  });

  it("rejects malicious QR / invite URLs pointing to private/SSRF endpoints or missing fields", () => {
    expect(
      parsePeerInviteUrl(
        "https://anny-bre.pages.dev/?pair_h=evil&pair_e=http://169.254.169.254/latest/meta-data&pair_s=abc123"
      )
    ).toBeNull();
    expect(
      parsePeerInviteUrl("https://anny-bre.pages.dev/?pair_h=evil&pair_e=http://127.0.0.1:8787/a2a/peer/x&pair_s=abc")
    ).toBeNull();
    expect(parsePeerInviteUrl("https://anny-bre.pages.dev/?pair_h=onlyhandle")).toBeNull();
    expect(parsePeerInviteUrl("not-a-url")).toBeNull();
  });
});
