import { describe, expect, it } from "vitest";
import { actionReceipt } from "../../src/core/receipts.js";

describe("action receipts", () => {
  it("never calls a practice booking done", () => {
    expect(actionReceipt({ status: "completed", card: { type: "a2a", venueType: "cinema" } })).toMatch(/^Practice/);
    expect(actionReceipt({ status: "completed", card: { type: "web_booking", state: "stopped" } })).toMatch(/^Not done/);
  });
  it("stamps only what really happened", () => {
    expect(actionReceipt({ status: "completed", made: "reminder" })).toBe("Done · Annie reminders");
    expect(actionReceipt({ status: "awaiting_approval" })).toMatch(/waiting for your yes/);
    expect(actionReceipt({ status: "completed" })).toBe("");
    expect(actionReceipt({ status: "failed", made: "reminder" })).toBe("");
  });
});
