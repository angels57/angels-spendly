import { expect, it } from "vitest";
import { pace, comparisonWindow, purchaseCents } from "./plan-pace";
const period = { from: "2026-12-15", end: "2026-12-30", to: "2026-12-31" };
it("includes today and excludes payday without rounding up", () => {
  expect(
    pace("2026-12-26", period, 12500000, 15000000, 27500000, "COP"),
  ).toEqual({ days: 5, daily: 2500000, status: "steady" });
  expect(pace("2026-12-30", period, 100, 0, 100, "COP").daily).toBe(100);
  expect(pace("2026-12-28", period, 10000, 0, 10000, "COP").daily).toBe(3300);
  expect(pace("2026-12-28", period, 10000, 0, 10000, "USD").daily).toBe(3333);
});
it("distinguishes fast spending, exhausted caps and overspending", () => {
  expect(pace(period.from, period, 50, 50, 100, "USD").status).toBe("fast");
  expect(pace(period.from, period, 0, 0, 0, "COP").status).toBe("empty");
  expect(pace(period.from, period, -120, 150, 30, "COP")).toMatchObject({
    daily: 0,
    status: "over",
  });
});
it("matches equal days across February and the new year", () => {
  const schedule = { first_day: 15, second_day: 31 };
  expect(
    comparisonWindow(
      "2027-03-14",
      { from: "2027-02-28", to: "2027-03-15", end: "2027-03-14" },
      schedule,
    ),
  ).toEqual({
    days: 13,
    previous: { from: "2027-02-15", to: "2027-02-28" },
    current: { from: "2027-02-28", to: "2027-03-13" },
  });
  expect(
    comparisonWindow(
      "2027-01-02",
      { from: "2026-12-31", to: "2027-01-15", end: "2027-01-14" },
      schedule,
    ).previous.to,
  ).toBe("2026-12-18");
});
it("rejects ambiguous, negative and invalid purchases", () => {
  expect(purchaseCents("19,75", "EUR", "es")).toBe(1975);
  expect(purchaseCents("50.000", "COP", "es")).toBe(5000000);
  expect(purchaseCents("1,200.55", "USD", "en")).toBe(120055);
  for (const v of ["0", "-5", "2e3", "50.000", "12,5", ""])
    expect(purchaseCents(v, "COP", "en")).toBeNull();
});
