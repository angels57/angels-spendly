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
      expect(
        locale.topics[task.path.split("?")[0]].steps.length,
      ).toBeGreaterThan(1);
    expect(Object.keys(locale.topics)).toEqual(Object.keys(guide.es.topics));
  }
});

import { taskEvidence } from "./pay-tasks";
import type { Activity } from "./period-report";
const row = {
  kind: "expense",
  category_id: null,
  name: null,
  bucket: null,
  cents: 100,
  entries: 1,
} as const;
const activity: Activity = {
  rows: [
    { ...row, kind: "income", name: "Sueldo", cents: p.income - 100 },
    { ...row, kind: "income", name: "Salary" },
    { ...row, bucket: "extra", cents: p.extra },
    { ...row, bucket: "obligations", cents: p.obligations },
    row,
  ],
  reserve: 0,
  savings: p.savings,
  foreignCount: 1,
  earliest: null,
};
it("suma ingresos y separa cuotas, ahorro y abonos sin marcar gastos ordinarios", () => {
  const e = taskEvidence(payTasks(p), activity, []);
  for (const k of ["income", "obligations", "extra", "savings"] as const)
    expect(e[k]).toEqual({ value: p[k], target: p[k] });
  expect(e.needs).toBeUndefined();
  expect(e.principal).toBeUndefined();
});
it("descuenta retiros y exige capital confirmado para cada pago vinculado", () => {
  const e = taskEvidence(
    payTasks(p),
    { ...activity, reserve: -p.extra, savings: -100 },
    [
      { credit: "a", capital: 500 },
      { credit: "b", capital: null },
      { credit: null, capital: null },
    ],
  );
  expect(e.extra?.value).toBe(0);
  expect(e.savings?.value).toBe(-100);
  expect(e.principal).toEqual({ value: 1, target: 2 });
  expect(
    taskEvidence(payTasks(p), activity, [{ credit: "a", capital: 0 }])
      .principal,
  ).toEqual({ value: 1, target: 1 });
});

it("no completa el sueldo con primas, otros ingresos ni ingresos sin categoría", () => {
  const rows = [
    "Sueldo",
    "Primas y bonificaciones",
    "Otros ingresos",
    null,
  ].map((name, i) => ({
    ...row,
    kind: "income" as const,
    name,
    cents: i === 0 ? 159500000 : 158000000,
  }));
  expect(taskEvidence(payTasks(p), { ...activity, rows }, []).income).toEqual({
    value: 159500000,
    target: p.income,
  });
});
