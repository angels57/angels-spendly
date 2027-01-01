import { expect, it } from "vitest";
import {
  projectionStatus,
  closingMargin,
  outlook,
  simulate,
  dailyPlan,
  runway,
  untilPayday,
  setAside,
} from "./outlook";
import { recommend } from "./home-assistant";
const today = "2026-12-30";
const day = {
  occurred_on: today,
  amount: 30,
  category_id: "fun",
  recurring_id: null,
  agenda_due: null,
  kind: "expense",
};
const context = {
  period: { from: "2026-12-28", to: "2027-01-03" },
  plan: {
    first_day: 3,
    second_day: 28,
    income: 20000,
    savings: 0,
    wants: 5000,
    extra: 0,
    needs: 0,
    obligations: 0,
    categories: ["fun"],
  },
  activity: {
    savings: 0,
    reserve: 0,
    foreignCount: 0,
    earliest: null,
    rows: [
      {
        kind: "expense" as const,
        name: "Cinema",
        category_id: "fun",
        bucket: null,
        entries: 1,
        cents: 3000,
      },
    ],
  },
};
it("projects only remaining days and bills before payday, without repeating recurring expenses", () => {
  const r = outlook(
    today,
    [day, { ...day, recurring_id: "auto" }],
    10000,
    [
      { day: "2027-01-03", cents: 5000 },
      { day: "2027-01-01", cents: 2000 },
    ],
    context,
  );
  expect(r.projection).toMatchObject({
    trend: 3000,
    due: 2000,
    close: 5000,
    margin: -3000,
  });
  expect(r.opportunity).toEqual({ name: "Cinema", amount: 3000, cut: 300 });
});
it("does not extrapolate on day two or on closing day", () => {
  expect(
    outlook(
      "2026-12-29",
      [{ ...day, occurred_on: "2026-12-29" }],
      100,
      [],
      context,
    ).projection,
  ).toMatchObject({ limited: true, trend: 0 });
  expect(outlook("2027-01-02", [day], 100, [], context).projection?.trend).toBe(
    0,
  );
});
it("compares adjacent weeks without counting future income", () => {
  const r = outlook(
    today,
    [
      day,
      { ...day, occurred_on: "2026-12-23" },
      { ...day, kind: "income", occurred_on: "2026-12-31" },
    ],
    100,
    [],
  );
  expect(r.week).toEqual({ income: 0, expense: 3000, count: 1 });
  expect(r.previous).toEqual(r.week);
  expect(r.projection).toBeNull();
});
it("accepts localized questions and rejects ambiguous amounts", () => {
  expect(simulate("¿Puedo gastar $100.000?", "COP")).toBe(10000000);
  expect(simulate("Can I spend $20.50?", "USD")).toBe(2050);
  for (const value of ["-30", "100 y 200", "0", "1.20"])
    expect(simulate(value, "COP")).toBeNull();
});
it("understands the same phrases as quick entry", () => {
  for (const value of ["300 mil", "zapatos 300 mil", "¿Puedo gastar 300 mil?"])
    expect(simulate(value, "COP")).toBe(30000000);
  expect(simulate("19,75", "EUR")).toBe(1975);
  expect(simulate("1,200.55", "USD")).toBe(120055);
  for (const value of ["", "zapatos", "2e3", "5 mil y 12 mil", "30 usd"])
    expect(simulate(value, "COP")).toBeNull();
});
it("answers with cash first, then discretionary money, then the budget", () => {
  expect(projectionStatus(-1, 5, -5)).toBe("shortfall");
  expect(projectionStatus(100, -5, -5)).toBe("overWants");
  expect(projectionStatus(100, -5, 0)).toBe("overBudget");
  expect(projectionStatus(100, 5, 0)).toBe("withinBudget");
});
it("reserves bills before payday and pending savings, not payday bills", () => {
  const dues = [
    { day: "2026-12-28", cents: 1000 },
    { day: "2027-01-02", cents: 2000 },
    { day: "2027-01-03", cents: 4000 },
  ];
  expect(untilPayday(10000, dues, 500, "2027-01-03")).toEqual({
    due: 3000,
    left: 6500,
  });
  expect(untilPayday(1000, dues, 500, "2027-01-03").left).toBe(-2500);
});
it("prioritizes uncovered bills over predicted overruns", () => {
  const input = {
    today,
    balance: 10000,
    credits: [],
    dues: [],
    plan: context.plan,
    activity: context.activity,
    projection: { margin: -2000, close: 3000 },
  };
  expect(recommend(input).kind).toBe("forecast");
  expect(
    recommend({ ...input, dues: [{ day: today, cents: 20000, label: "Bill" }] })
      .kind,
  ).toBe("shortfall");
});
it("reserves savings and avoids counting forecast spending twice", () => {
  const p = {
    close: 15000,
    margin: 12000,
    trend: 3000,
    due: 0,
    limited: false,
    days: 3,
    payday: "2027-01-02",
  };
  expect(dailyPlan(p, 6000, 0, "COP")).toEqual({ daily: 4000, cut: 0, gap: 0 });
  expect(dailyPlan(p, 6000, 10000, "COP")).toEqual({
    daily: 600,
    cut: 1000,
    gap: 0,
  });
  expect(dailyPlan(p, 6000, 13500, "COP")).toEqual({
    daily: 0,
    cut: 3000,
    gap: 1500,
  });
  expect(dailyPlan(p, 0, 0, "COP").daily).toBe(5000);
});
it("explains changes by category and ignores income", () => {
  const r = outlook(
    today,
    [
      day,
      { ...day, amount: 10, occurred_on: "2026-12-23" },
      { ...day, category_id: null, amount: 45, occurred_on: "2026-12-23" },
      { ...day, kind: "income" },
    ],
    100,
    [],
  );
  expect(r.drivers.map((x) => x.delta)).toEqual([-4500, 2000]);
  expect(outlook(today, [day], 100, []).drivers).toEqual([]);
});
it("groups overdue bills today, excludes payday and reconciles rounded daily balances", () => {
  const dues = ["2026-12-28", today, "2027-01-01", "2027-01-03"].map((day) => ({
    day,
    label: "Bill",
    cents: 500,
  }));
  const p = outlook(
    today,
    [{ ...day, amount: 30.01 }],
    6000,
    dues,
    context,
  ).projection!;
  const path = runway(today, 6000, 1000, dues, p, 1000);
  expect(path.days[0].due).toBe(1000);
  expect(path.payday).toHaveLength(1);
  expect(path.first?.day).toBe("2027-01-02");
  expect(path.last.protectedBalance).toBe(p.close - 2000);
  expect(runway(today, 6000, 1000, dues, p, 0).first).toBeUndefined();
});
it("allows exact coverage on the last day without counting the next salary", () => {
  const p = outlook("2027-01-02", [], 500, [], context).projection!;
  expect(runway("2027-01-02", 500, 200, [], p, 300).first).toBeUndefined();
  expect(
    runway("2027-01-02", 500, 200, [], p, 301).first?.protectedBalance,
  ).toBe(-1);
});
it("reserves the purchase and savings exactly once", () => {
  expect(closingMargin(78721700, 20000000, 10000000)).toBe(48721700);
  expect(closingMargin(301, 200, 101)).toBe(0);
  expect(closingMargin(301, 200, 102)).toBe(-1);
});

it.each([
  [100, -1, "overBudget"],
  [0, 0, "withinBudget"],
  [-1, 50, "shortfall"],
  [-1, -1, "shortfall"],
  [0, -1, "overBudget"],
  [1, 0, "withinBudget"],
] as const)("distinguishes cash %i from budget %i", (cash, budget, status) => {
  expect(projectionStatus(cash, budget)).toBe(status);
});

it("saving does not change what is left until payday", () => {
  const goal = 20000,
    ledger = 100000;
  const left = (saved: number) =>
    untilPayday(
      ledger - setAside(ledger, ledger - saved),
      [{ day: "2027-01-02", cents: 3000 }],
      Math.max(0, goal - saved),
      "2027-01-03",
    ).left;
  expect(left(0)).toBe(77000);
  expect(left(5000)).toBe(77000);
  expect(left(20000)).toBe(77000);
  // Beyond the goal, the extra is no longer spendable either.
  expect(left(25000)).toBe(72000);
});
it("withdrawing more than was recorded never adds money", () => {
  expect(setAside(1000, 1500)).toBe(0);
});
