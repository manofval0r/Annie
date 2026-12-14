import { describe, expect, it, vi } from "vitest";
import {
  detectChallengeOrPayment,
  parseBrowserActionJson,
  runInteractiveBrowserTask,
} from "../../src/tools/browser.js";

describe("Round 49: Interactive Multi-Step Browser Agent (Observe -> Act -> Verify)", () => {
  it("detects CAPTCHA walls and payment/checkout gates without false positives on normal pages", () => {
    const clean = detectChallengeOrPayment(
      "https://silverbirdcinemas.com/movies",
      "Silverbird Cinemas — Showtimes",
      "Dune: Part Three playing at 7:30 PM and 9:45 PM",
      [{ ref: 1, role: "button", label: "Select Showtime", tag: "button" }]
    );
    expect(clean.challengeDetected).toBe(false);
    expect(clean.paymentGateDetected).toBe(false);

    const captcha = detectChallengeOrPayment(
      "https://example.com/tickets",
      "Just a moment...",
      "Please verify you are human to continue",
      []
    );
    expect(captcha.challengeDetected).toBe(true);

    const payment = detectChallengeOrPayment(
      "https://tickets.example.com/checkout",
      "Checkout",
      "Enter your card number and CVV to complete purchase",
      [{ ref: 2, role: "button", label: "Pay Now $24.00", tag: "button" }]
    );
    expect(payment.paymentGateDetected).toBe(true);
  });

  it("validates planner JSON actions and rejects SSRF private URLs", () => {
    expect(parseBrowserActionJson('{"type":"click","ref":4,"reason":"open showtimes"}')).toEqual({
      type: "click",
      ref: 4,
      reason: "open showtimes",
    });
    expect(parseBrowserActionJson('{"type":"type","ref":2,"text":"Dune","submit":true}')).toEqual({
      type: "type",
      ref: 2,
      text: "Dune",
      submit: true,
      reason: undefined,
    });
    expect(parseBrowserActionJson('{"type":"goto","url":"https://127.0.0.1/admin"}')).toBeNull();
    expect(parseBrowserActionJson('{"type":"goto","url":"http://169.254.169.254/latest"}')).toBeNull();
    expect(parseBrowserActionJson('{"type":"click","ref":999}')).toBeNull();
  });

  it("runs a multi-step type -> click -> done loop and closes cleanly when complete", async () => {
    let stepIdx = 0;
    const clicked: string[] = [];
    const typed: Array<{ sel: string; text: string }> = [];
    const closeSpy = vi.fn(async () => {});
    const disconnectSpy = vi.fn();

    const fakePage = {
      setViewport: vi.fn(async () => {}),
      goto: vi.fn(async () => {}),
      click: vi.fn(async (sel: string) => {
        clicked.push(sel);
      }),
      type: vi.fn(async (sel: string, text: string) => {
        typed.push({ sel, text });
      }),
      keyboard: { press: vi.fn(async () => {}) },
      screenshot: vi.fn(async () => "AAAA"),
      evaluate: vi.fn(async () => {
        stepIdx += 1;
        if (stepIdx === 1) {
          return {
            title: "Silverbird Cinemas",
            finalUrl: "https://silverbirdcinemas.com/",
            bodyText: "Search movies and showtimes",
            hasPasswordInput: false,
            elements: [{ ref: 1, role: "textbox", label: "Search movies", tag: "input", type: "search" }],
          };
        }
        return {
          title: "Dune: Part Three — Showtimes",
          finalUrl: "https://silverbirdcinemas.com/dune",
          bodyText: "Dune: Part Three: Friday 6:30 PM, 9:15 PM at Victoria Island",
          hasPasswordInput: false,
          elements: [{ ref: 1, role: "button", label: "6:30 PM", tag: "button" }],
        };
      }),
    };

    const puppeteerOverride = {
      launch: vi.fn(async () => ({
        sessionId: () => "sess-123",
        newPage: async () => fakePage,
        close: closeSpy,
        disconnect: disconnectSpy,
      })),
    };

    const res = await runInteractiveBrowserTask("https://silverbirdcinemas.com/", {
      puppeteerOverride,
      maxSteps: 4,
      planNextAction: async (obs) => {
        if (obs.url.endsWith("/")) {
          return { type: "type", ref: 1, text: "Dune", submit: true };
        }
        return { type: "done", answer: "Dune: Part Three plays Friday at 6:30 PM and 9:15 PM." };
      },
    });

    expect(res.status).toBe("completed");
    expect(res.answer).toContain("6:30 PM");
    expect(typed).toEqual([{ sel: '[data-annie-ref="1"]', text: "Dune" }]);
    expect(res.steps.length).toBe(2);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(disconnectSpy).not.toHaveBeenCalled();
  });

  it("hard-stops with warm session disconnect() when encountering a payment gate", async () => {
    const closeSpy = vi.fn(async () => {});
    const disconnectSpy = vi.fn();
    const clickSpy = vi.fn(async () => {});

    const fakePage = {
      setViewport: vi.fn(async () => {}),
      goto: vi.fn(async () => {}),
      click: clickSpy,
      screenshot: vi.fn(async () => "BBBB"),
      evaluate: vi.fn(async () => ({
        title: "Ticket Checkout",
        finalUrl: "https://silverbirdcinemas.com/checkout",
        bodyText: "2 tickets selected. Enter card number and CVV to pay now.",
        hasPasswordInput: false,
        elements: [{ ref: 1, role: "button", label: "Pay Now $20", tag: "button" }],
      })),
    };

    const res = await runInteractiveBrowserTask("https://silverbirdcinemas.com/checkout", {
      keepWarmOnHandoff: true,
      puppeteerOverride: {
        launch: vi.fn(async () => ({
          sessionId: () => "sess-warm-99",
          newPage: async () => fakePage,
          close: closeSpy,
          disconnect: disconnectSpy,
        })),
      },
      planNextAction: vi.fn(async () => ({ type: "click" as const, ref: 1 })),
    });

    expect(res.status).toBe("handoff");
    expect(res.handoffReason).toBe("payment_required");
    expect(res.sessionId).toBe("sess-warm-99");
    expect(clickSpy).not.toHaveBeenCalled();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(closeSpy).not.toHaveBeenCalled();

    // Without keepWarmOnHandoff, handoff closes the browser cleanly so sessions don't leak
    const closeSpy2 = vi.fn(async () => {});
    const disconnectSpy2 = vi.fn();
    await runInteractiveBrowserTask("https://silverbirdcinemas.com/checkout", {
      puppeteerOverride: {
        launch: vi.fn(async () => ({
          sessionId: () => "sess-ephemeral",
          newPage: async () => fakePage,
          close: closeSpy2,
          disconnect: disconnectSpy2,
        })),
      },
      planNextAction: vi.fn(async () => ({ type: "click" as const, ref: 1 })),
    });
    expect(closeSpy2).toHaveBeenCalledTimes(1);
    expect(disconnectSpy2).not.toHaveBeenCalled();
  });
});
