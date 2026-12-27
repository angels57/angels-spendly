import { expect, it } from "vitest";
import { periodAt, summarize, type Activity } from "./period-report";
const plan = {
  list_id: "list",
  currency: "COP",
  first_day: 15,
  second_day: 31,
  income: 160000000,
  obligations: 38000000,
  needs: 47150000,
  savings: 20000000,
  extra: 25000000,
  wants: 17500000,
  categories: ["73000000-0000-4000-8000-000000000005"],
};
it("closes the previous period at payday and keeps its budget", () => {
  const versions = [
    { effective_on: "2027-01-15", snapshot: plan },
    { effective_on: "2026-12-31", snapshot: { ...plan, wants: 1000 } },
  ];
  expect(periodAt("2027-01-15", 1, plan, versions)).toMatchObject({
    from: "2026-12-31",
    end: "2027-01-14",
    until: "2027-01-15",
    plan: { wants: 1000 },
    reference: false,
  });
  expect(periodAt("2027-01-15", 0, plan, versions)).toMatchObject({
    from: "2027-01-15",
    until: "2027-01-16",
    scheduledEnd: "2027-01-30",
  });
  expect(periodAt("2027-01-15", 2, plan, versions).reference).toBe(true);
});
it("handles February and a year boundary", () => {
  expect(periodAt("2028-03-01", 0, plan, []).from).toBe("2028-02-29");
  expect(periodAt("2027-02-28", 1, plan, []).end).toBe("2027-02-27");
  expect(periodAt("2027-01-01", 0, plan, []).from).toBe("2026-12-31");
});
it("uses each payment once and keeps transfers out of spending", () => {
  const row: Activity["rows"][number] = {
    category_id: plan.categories[0],
    bucket: null,
    kind: "expense",
    name: null,
    cents: 100,
    entries: 1,
  };
  const result = summarize(plan, {
    earliest: null,
    foreignCount: 0,
    savings: 200,
    reserve: -100,
    rows: [
      row,
      { ...row, bucket: "extra" },
      { ...row, bucket: "obligations" },
      { ...row, category_id: null },
      { ...row, kind: "income", cents: 1000 },
    ],
  });
  expect(result.actual).toEqual({
    wants: 100,
    needs: 0,
    other: 100,
    extra: 100,
    obligations: 100,
    income: 1000,
    savings: 200,
  });
  expect(result.cash).toBe(500);
  expect(result.budget).toBe(127650000);
  expect(result.plannedCash).toBe(12350000);
});
