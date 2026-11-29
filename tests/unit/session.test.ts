import { describe, it, expect } from "vitest";
import { createApp } from "../../src/app.js";
import { createDb } from "../../src/db/client.js";
import { getSessionUserId, signSessionToken, verifySessionToken } from "../../src/core/session.js";

describe("Round 20: Signed HttpOnly Session Cookies & Multi-User Isolation", () => {
  it("signs, verifies, rejects tampered tokens, and rejects expired tokens", () => {
    const now = Date.now();
    const token = signSessionToken("usr-g-abc123", now);
    expect(verifySessionToken(token, now + 1000)).toBe("usr-g-abc123");

    // Tampered signature must be rejected
    expect(verifySessionToken(token.slice(0, -2) + "XX", now + 1000)).toBeNull();
    // Expired token (8 days later) must be rejected
    expect(verifySessionToken(token, now + 8 * 86400_000)).toBeNull();
    // Cookie parsing extracts annie_session cleanly
    expect(getSessionUserId(`other=1; annie_session=${token}; theme=dark`, now + 1000)).toBe("usr-g-abc123");
  });

  it("issues distinct isolated guest session cookies per browser and clears on logout", async () => {
    const db = createDb(":memory:");
    const app = createApp(db);

    const resA = await app.request("/api/me");
    const resB = await app.request("/api/me");
    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    const dataA = (await resA.json()) as { userId: string; authenticated: boolean };
    const dataB = (await resB.json()) as { userId: string; authenticated: boolean };
    expect(dataA.authenticated).toBe(false);
    expect(dataA.userId).toMatch(/^guest-/);
    expect(dataA.userId).not.toBe(dataB.userId);

    const setCookieA = resA.headers.get("set-cookie") || "";
    expect(setCookieA).toContain("annie_session=");
    expect(setCookieA).toContain("HttpOnly");

    // Passing cookie A back resolves the exact same guest userId
    const resA2 = await app.request("/api/me", { headers: { Cookie: setCookieA.split(";")[0] } });
    expect(((await resA2.json()) as { userId: string }).userId).toBe(dataA.userId);

    // Logout clears cookie
    const logout = await app.request("/auth/logout", { method: "POST" });
    expect(logout.status).toBe(200);
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
    db.close();
  });
});
