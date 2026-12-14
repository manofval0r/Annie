import { describe, expect, it, vi } from "vitest";
import { runInteractiveBrowserTask, validateCdpEndpoint } from "../../src/tools/browser.js";

describe("Round 50: Open-Source CDP Browser Overflow & Handoff Validation", () => {
  it("validates CDP WebSocket endpoints (allows wss:// public and ws://localhost, blocks private metadata IPs)", () => {
    expect(validateCdpEndpoint("wss://steel.example.com/v1/cdp").ok).toBe(true);
    expect(validateCdpEndpoint("ws://127.0.0.1:3000/").ok).toBe(true);
    expect(validateCdpEndpoint("ws://localhost:9222/devtools/browser/abc").ok).toBe(true);

    expect(validateCdpEndpoint("wss://169.254.169.254/cdp").ok).toBe(false);
    expect(validateCdpEndpoint("ws://10.0.0.5:9222/cdp").ok).toBe(false);
    expect(validateCdpEndpoint("https://steel.example.com/cdp").ok).toBe(false);
  });

  it("automatically overflows to BROWSER_CDP_URL when Cloudflare Browser Rendering hits its free daily cap", async () => {
    const closeSpy = vi.fn(async () => {});
    const fakePage = {
      setViewport: vi.fn(async () => {}),
      goto: vi.fn(async () => {}),
      screenshot: vi.fn(async () => "CCCC"),
      evaluate: vi.fn(async () => ({
        title: "Hacker News",
        finalUrl: "https://news.ycombinator.com/",
        bodyText: "1. Show HN: Lightpanda Zig Browser 2. Open Source AI Agents",
        hasPasswordInput: false,
        elements: [{ ref: 1, role: "link", label: "Show HN: Lightpanda", tag: "a", href: "https://lightpanda.io" }],
      })),
    };

    const connectSpy = vi.fn(async (arg: unknown) => {
      expect(arg).toEqual({ browserWSEndpoint: "wss://steel.example.com/cdp" });
      return {
        newPage: async () => fakePage,
        close: closeSpy,
      };
    });

    const res = await runInteractiveBrowserTask("https://news.ycombinator.com/", {
      browserBinding: { dummy: true },
      cdpUrl: "wss://steel.example.com/cdp",
      puppeteerOverride: {
        launch: vi.fn(async () => {
          throw new Error("429: Browser Rendering daily free limit reached");
        }),
        connect: connectSpy,
      },
      planNextAction: async () => ({
        type: "done",
        answer: "Top AI story on HN today: Show HN: Lightpanda Zig Browser.",
      }),
    });

    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(res.status).toBe("completed");
    expect(res.answer).toContain("Lightpanda");
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });
});
