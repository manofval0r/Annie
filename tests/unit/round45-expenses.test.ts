import { describe, expect, it } from "vitest";
import {
  categorizeExpense,
  evaluateBudgetStatus,
  extractExpenseFromText,
} from "../../src/tools/expenses.js";

describe("Round 45: Expense & Receipt Radar", () => {
  it("extracts multi-currency receipts and bank debit alerts accurately", () => {
    const ngn = extractExpenseFromText("Debit Alert: NGN 12,500.00 at Shoprite Ikeja on 2026-12-10");
    expect(ngn).toEqual({
      vendor: "Shoprite Ikeja",
      amount: 12500,
      currency: "NGN",
      category: "Groceries",
      occurredAt: "2026-12-10T12:00:00.000Z",
    });

    const usd = extractExpenseFromText("Uber receipt: $18.40 for ride to airport");
    expect(usd?.amount).toBe(18.4);
    expect(usd?.currency).toBe("USD");
    expect(usd?.category).toBe("Transport");

    expect(extractExpenseFromText("Weekly newsletter with zero prices")).toBeNull();
  });

  it("classifies categories and evaluates 80% warning / 100% hard-cap thresholds", () => {
    expect(categorizeExpense("Cloudflare Workers invoice")).toBe("Software");
    expect(categorizeExpense("EKEDC electricity bill")).toBe("Utilities");

    expect(evaluateBudgetStatus(79, 100)).toEqual({ status: "ok", pct: 79 });
    expect(evaluateBudgetStatus(80, 100)).toEqual({ status: "warning_80", pct: 80 });
    expect(evaluateBudgetStatus(112, 100)).toEqual({ status: "exceeded_100", pct: 112 });
  });
});
