import { margin, type Plan } from "./pay-plan";
export const stages = ["payday", "review", "closing"] as const;
export type Stage = (typeof stages)[number];
export function payTasks(plan: Plan) {
  const tasks = [
    {
      id: "income",
      stage: "payday",
      amount: plan.income,
      path: "/transactions",
    },
    {
      id: "obligations",
      stage: "payday",
      amount: plan.obligations,
      path: "/recurring",
    },
    { id: "needs", stage: "payday", amount: plan.needs, path: "/categories" },
    {
      id: "savings",
      stage: "payday",
      amount: plan.savings,
      path: "/plan/savings",
    },
    { id: "extra", stage: "payday", amount: plan.extra, path: "/plan/credits" },
    { id: "wants", stage: "payday", amount: plan.wants, path: "/" },
    {
      id: "buffer",
      stage: "payday",
      amount: margin(plan),
      path: "/plan/budget",
    },
    { id: "records", stage: "review", amount: null, path: "/transactions" },
    {
      id: "limits",
      stage: "review",
      amount: null,
      path: "/transactions?view=categories",
    },
    { id: "bank", stage: "review", amount: null, path: "/transactions" },
    { id: "principal", stage: "closing", amount: null, path: "/plan/credits" },
    { id: "report", stage: "closing", amount: null, path: "/plan/report" },
    { id: "surplus", stage: "closing", amount: null, path: "/plan/savings" },
  ] as const;
  return tasks.filter(
    (t) =>
      (t.amount === null || t.amount > 0) &&
      (t.id !== "principal" || plan.obligations + plan.extra > 0),
  );
}
export type Task = ReturnType<typeof payTasks>[number];

type Payment = { credit: string | null; capital: number | null };
export type Evidence = Partial<
  Record<Task["id"], { value: number; target: number }>
>;
export function taskEvidence(
  tasks: Task[],
  activity: import("./period-report").Activity,
  payments: Payment[],
): Evidence {
  const totals = {
    income: 0,
    obligations: 0,
    extra: activity.reserve,
    savings: activity.savings,
  };
  for (const row of activity.rows) {
    if (row.kind === "income") {
      if (isSalary(row.name)) totals.income += row.cents;
    } else if (row.bucket === "obligations" || row.bucket === "extra")
      totals[row.bucket] += row.cents;
  }
  const result: Evidence = {};
  for (const task of tasks) {
    const id = task.id;
    if (
      id === "income" ||
      id === "obligations" ||
      id === "extra" ||
      id === "savings"
    )
      result[id] = { value: totals[id], target: task.amount };
  }
  const linked = payments.filter((p) => p.credit !== null);
  if (linked.length)
    result.principal = {
      value: linked.filter((p) => p.capital != null).length,
      target: linked.length,
    };
  return result;
}

export function isSalary(name: string | null) {
  return /^(sueldo|salario|nómina|nomina|salary|paycheck|payroll)$/i.test(
    name?.trim() ?? "",
  );
}
