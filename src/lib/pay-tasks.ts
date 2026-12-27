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
    { id: "savings", stage: "payday", amount: plan.savings, path: "/plan" },
    { id: "extra", stage: "payday", amount: plan.extra, path: "/plan" },
    { id: "wants", stage: "payday", amount: plan.wants, path: "/" },
    { id: "buffer", stage: "payday", amount: margin(plan), path: "/plan" },
    { id: "records", stage: "review", amount: null, path: "/transactions" },
    { id: "limits", stage: "review", amount: null, path: "/categories" },
    { id: "bank", stage: "review", amount: null, path: "/transactions" },
    { id: "principal", stage: "closing", amount: null, path: "/plan" },
    { id: "report", stage: "closing", amount: null, path: "/plan/report" },
    { id: "surplus", stage: "closing", amount: null, path: "/plan" },
  ] as const;
  return tasks.filter(
    (t) =>
      (t.amount === null || t.amount > 0) &&
      (t.id !== "principal" || plan.obligations + plan.extra > 0),
  );
}
export type Task = ReturnType<typeof payTasks>[number];
