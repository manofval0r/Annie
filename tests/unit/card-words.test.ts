import { describe, expect, it } from "vitest";
import { automationTitle, emailHeading } from "../../web/src/components/cardWords";

describe("card headings never repeat what the person asked", () => {
  it("emails: a sender or a folder, else a count", () => {
    expect(emailHeading("Unread", 6)).toBe("6 unread");
    expect(emailHeading(undefined, 1)).toBe("1 unread");
    expect(emailHeading("From ada@example.com", 3)).toBe("From ada@example.com");
    expect(emailHeading("Promotions", 3)).toBe("Promotions");
    expect(emailHeading("my design interview", 3)).toBe("3 emails");
    expect(emailHeading("from:ada newer_than:7d", 1)).toBe("1 email");
  });
  it("automations: a real name stays, the request does not", () => {
    expect(automationTitle("Waiting for Doomsday", "agent_task", "tell me when Doomsday comes out")).toBe("Waiting for Doomsday");
    expect(automationTitle("Every weekday at 8am send", "cron_routine", "every weekday  at 8am send me the news")).toBe("Repeating task");
    expect(automationTitle("", "nope")).toBe("Automation");
  });
});
