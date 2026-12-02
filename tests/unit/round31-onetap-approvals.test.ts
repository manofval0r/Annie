import { describe, expect, it } from "vitest";
import { parseTelegramCallbackData } from "../../src/channels/telegram.js";
import { sendWebPushToSubscriptions } from "../../src/tools/web-push.js";

describe("Round 31: 1-Tap Telegram callback_query & Web Push actions[]", () => {
  it("parses valid Telegram inline callback payloads and rejects malformed/hostile ones", () => {
    expect(parseTelegramCallbackData("peer_approve:prop-a1b2c3")).toEqual({ kind: "peer_approve", id: "prop-a1b2c3" });
    expect(parseTelegramCallbackData("peer_decline:prop-999")).toEqual({ kind: "peer_decline", id: "prop-999" });
    expect(parseTelegramCallbackData("apr_yes:apr-1234")).toEqual({ kind: "apr_yes", id: "apr-1234" });
    expect(parseTelegramCallbackData("apr_no:apr-1234")).toEqual({ kind: "apr_no", id: "apr-1234" });

    expect(parseTelegramCallbackData("unknown:123")).toBeNull();
    expect(parseTelegramCallbackData("peer_approve:../etc/passwd")).toBeNull();
    expect(parseTelegramCallbackData("apr_yes:id; DROP TABLE")).toBeNull();
    expect(parseTelegramCallbackData("")).toBeNull();
  });

  it("supports Web Push notification actions[] cleanly", async () => {
    const res = await sendWebPushToSubscriptions(
      [],
      {
        title: "Directions: NUTM, Lagos",
        body: "Tap to launch Maps.",
        url: "https://www.google.com/maps/dir/?api=1&destination=NUTM%2C+Lagos&dir_action=navigate",
        actions: [{ action: "open_maps", title: "Open Maps" }],
      },
      { publicKey: "", privateKey: "", subject: "mailto:test@example.com" }
    );
    expect(res).toEqual({ sent: 0, expiredIds: [] });
  });
});
