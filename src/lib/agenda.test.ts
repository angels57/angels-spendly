import { it, expect } from "vitest";
import { schedule, urgent, weekAhead } from "./agenda";
import type { RecurringRow } from "./data";
const r = {
  kind: "expense",
  frequency: "monthly",
  startDate: "2028-01-31",
  nextRun: "2028-01-31",
} as RecurringRow;
it("keeps month-end anchors across leap days", () => {
  expect(schedule(r, "2028-04-01")).toEqual([
    "2028-01-31",
    "2028-02-29",
    "2028-03-31",
  ]);
  expect(schedule({ ...r, kind: "income" }, "2028-04-01")).toEqual([]);
});
it("ends semimonthly schedules on the last included date", () => {
  expect(
    schedule(
      {
        ...r,
        frequency: "semimonthly",
        firstDay: 15,
        secondDay: 31,
        endDate: "2028-02-29",
      },
      "2028-04-01",
    ),
  ).toEqual(["2028-01-31", "2028-02-15", "2028-02-29"]);
});
it("combines same-day dues and excludes day eight", () => {
  const rows = ["2028-02-01", "2028-02-01", "2028-02-07"].map((day) => ({
    day,
    cents: 10,
    label: "x",
  }));
  expect(urgent(rows, "2028-01-31")?.cents).toBe(20);
  expect(weekAhead(rows, "2028-01-31")).toHaveLength(2);
});
it("omits installments already paid after a gap", () => {
  expect(schedule(r, "2028-04-01", new Set(["2028-02-29"]))).toEqual([
    "2028-01-31",
    "2028-03-31",
  ]);
});
