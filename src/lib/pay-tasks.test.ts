import { expect, it } from "vitest";
import { payTasks } from "./pay-tasks";
import { guide } from "@/i18n/guide";
const p = {
  list_id: "a",
  currency: "COP",
  income: 160000000,
  obligations: 38000000,
  needs: 47150000,
  wants: 17500000,
  savings: 20000000,
  extra: 25000000,
  categories: [],
  first_day: 15,
  second_day: 31,
};
it("uses all current allocations and their unallocated remainder", () => {
  const tasks = payTasks(p);
  expect(tasks).toHaveLength(13);
  expect(tasks.find((t) => t.id === "buffer")?.amount).toBe(12350000);
  expect(tasks.find((t) => t.id === "savings")?.amount).toBe(p.savings);
  expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
});
it("skips commitments that do not apply", () => {
  const tasks = payTasks({ ...p, extra: 0, obligations: 0 });
  expect(
    tasks.some((t) => ["principal", "obligations", "extra"].includes(t.id)),
  ).toBe(false);
});
it("provides a screen guide for every destination", () => {
  for (const locale of [guide.es, guide.en]) {
    for (const task of payTasks(p))
      expect(locale.topics[task.path].steps.length).toBeGreaterThan(1);
    expect(Object.keys(locale.topics)).toEqual(Object.keys(guide.es.topics));
  }
});
