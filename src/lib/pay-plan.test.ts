import { describe, it, expect } from "vitest";
import {
  payPeriod,
  available,
  planSchema,
  margin,
  afterCommitments,
  type Plan,
} from "./pay-plan";
import type { SummaryRow } from "./data";
const id = "60000000-0000-4000-8000-000000000001";
const p: Plan = {
  list_id: id,
  currency: "COP",
  first_day: 15,
  second_day: 31,
  income: 160000000,
  obligations: 38000000,
  needs: 47150000,
  savings: 20000000,
  extra: 25000000,
  wants: 17500000,
  categories: [id],
};
const row: SummaryRow = {
  categoryId: id,
  currency: "COP",
  kind: "expense",
  count: 1,
  amountCents: 11000000,
};
const categories = [{ id, budgetCents: null }];
describe("pay period", () => {
  it.each([
    [2027, 0, 1, "2026-12-31", "2027-01-14"],
    [2027, 1, 28, "2027-02-28", "2027-03-14"],
    [2028, 1, 28, "2028-02-15", "2028-02-28"],
    [2028, 1, 29, "2028-02-29", "2028-03-14"],
    [2027, 3, 15, "2027-04-15", "2027-04-29"],
  ] as const)("covers %i %i %i", (y, m, d, from, end) =>
    expect(payPeriod(new Date(y, m, d), p)).toMatchObject({ from, end }),
  );
  it("previews spending until the last day of February", () => {
    const plan = { ...p, income: 200000000, wants: 50000000 };
    expect(payPeriod(new Date(2027, 1, 16), plan).to).toBe("2027-02-28");
    const expense = { ...row, amountCents: 15000000 };
    expect(available(plan, categories, [expense], [expense]).remaining).toBe(
      35000000,
    );
  });
  it("validates allocations and dates", () => {
    expect(planSchema.safeParse(p).success).toBe(true);
    expect(margin(p)).toBe(12350000);
    for (const change of [
      { income: 10 },
      { first_day: 28 },
      { second_day: 15 },
      { categories: [] },
      { extra: -1 },
    ])
      expect(planSchema.safeParse({ ...p, ...change }).success).toBe(false);
  });
  it("counts selected expenses once and excludes reserved payments", () => {
    expect(
      available(
        p,
        categories,
        [
          row,
          { ...row, kind: "income" },
          { ...row, currency: "USD" },
          { ...row, categoryId: null },
          { ...row, categoryId: "loan" },
        ],
        [row],
      ).remaining,
    ).toBe(6500000);
  });
  it("keeps the prior month in the period and resets monthly caps", () => {
    expect(
      available(p, [{ id, budgetCents: 5000000 }], [row], []).remaining,
    ).toBe(5000000);
  });
  it("identifies the cap that reduces the spending limit", () => {
    expect(
      available(p, [{ id, budgetCents: 12000000 }], [row], [row]),
    ).toMatchObject({ cap: "categories", remaining: 1000000 });
    expect(available(p, categories, [], [row, row, row])).toMatchObject({
      cap: "monthly",
      remaining: 2000000,
    });
  });
  it("keeps negative balances", () => {
    expect(available(p, categories, [row, row], []).remaining).toBe(-4500000);
    expect(available(p, categories, [], [row, row, row]).remaining).toBe(
      2000000,
    );
  });
});

it("reduces discretionary money when personal loans exceed the unassigned amount", () => {
  const result = available(p, categories, [row], []);
  expect(result.remaining).toBe(6500000);
  expect(afterCommitments(p, result, 0)).toMatchObject({
    remaining: 6500000,
    buffer: 12350000,
  });
  expect(afterCommitments(p, result, 14350000)).toMatchObject({
    remaining: 4500000,
    buffer: 0,
  });
});
