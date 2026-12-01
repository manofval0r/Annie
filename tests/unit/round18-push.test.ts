import { afterEach, describe, expect, it, vi } from "vitest";
import { isValidPushEndpoint, sendWebPushToSubscriptions } from "../../src/tools/web-push.js";

describe("Round 18: Offline Web Push (VAPID) Security & Delivery", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("allows public HTTPS push service endpoints and blocks HTTP/private SSRF targets", () => {
    expect(isValidPushEndpoint("https://fcm.googleapis.com/fcm/send/abc123")).toBe(true);
    expect(isValidPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/xyz")).toBe(true);
    expect(isValidPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isValidPushEndpoint("https://127.0.0.1/push")).toBe(false);
    expect(isValidPushEndpoint("https://169.254.169.254/latest/meta-data")).toBe(false);
  });

  it("prunes invalid endpoints and returns 0 when VAPID keys are missing", async () => {
    const res = await sendWebPushToSubscriptions(
      [{ id: "ps-1", endpoint: "https://fcm.googleapis.com/fcm/send/x", p256dh: "a", auth: "b" }],
      { title: "Annie", body: "Reminder" },
      { publicKey: "", privateKey: "", subject: "mailto:test@example.com" }
    );
    expect(res).toEqual({ sent: 0, expiredIds: [] });
  });

  it("flags private/invalid endpoints for pruning even when VAPID keys are set", async () => {
    const mockFetch = vi.fn();
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const res = await sendWebPushToSubscriptions(
      [{ id: "ps-bad", endpoint: "https://127.0.0.1/evil", p256dh: "a", auth: "b" }],
      { title: "Annie", body: "Test" },
      { publicKey: "pub", privateKey: "priv", subject: "mailto:test@example.com" }
    );
    expect(res.sent).toBe(0);
    expect(res.expiredIds).toEqual(["ps-bad"]);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
