import { dueOn, urgent } from "./agenda";
import { shift, type Activity } from "./period-report";
import { isSalary } from "./pay-tasks";
type Due = { day: string; cents: number; label: string };
export type AdviceInput = {
  projection?: { margin: number; close: number } | null;
  balance: number;
  /** Expenses already recorded for a later day this period. */
  planned?: number;
  today: string;
  dues: Due[];
  credits: (Due & { linked: boolean })[];
  activity: Activity;
  plan: {
    wants: number;
    savings: number;
    categories: string[];
    needs: number;
    obligations: number;
    extra: number;
  } | null;
};
export function nearLimit(amount: number, limit: number) {
  return amount > 0 && amount >= limit * 0.85;
}
export function savingsGap(target: number, net: number) {
  return target > 0 ? Math.max(0, target - Math.max(0, net)) : 0;
}
export function recommend({
  projection,
  balance,
  planned = 0,
  today,
  dues,
  credits,
  activity: a,
  plan,
}: AdviceInput) {
  const due = dues.reduce((s, d) => s + d.cents, planned);
  if (balance < due)
    return { kind: "shortfall", due, gap: due - balance } as const;
  const overdue = dues.filter((d) => d.day < today);
  if (overdue.length) {
    const cents = overdue.reduce((s, d) => s + d.cents, 0);
    return {
      kind: "overdue",
      count: overdue.length,
      cents,
      first: overdue[0],
    } as const;
  }
  const batch = urgent(dues, today);
  if (batch && dues.filter((d) => d.day === batch.day).length > 1)
    return { kind: "batch", batch } as const;
  const credit = credits.find(
    (c) =>
      c.day <= shift(today, 7) &&
      dues.some((d) => d.day === c.day && d.cents === c.cents),
  );
  if (credit) {
    if (dues[0].day < credit.day)
      return { kind: "batch", batch: dueOn(dues, dues[0].day) } as const;
    return {
      kind: "credit",
      credit,
    } as const;
  }
  const expenses = a.rows.filter((r) => r.kind === "expense");
  const spent = expenses.reduce((s, r) => s + r.cents, 0);
  const unclassified = a.rows.reduce(
    (s, r) => s + (r.category_id ? 0 : r.entries),
    0,
  );
  if (plan) {
    const wants = expenses.reduce(
      (s, r) =>
        s +
        (r.category_id &&
        plan.categories.includes(r.category_id) &&
        r.bucket !== "extra" &&
        r.bucket !== "obligations"
          ? r.cents
          : 0),
      0,
    );
    const budget = plan.needs + plan.wants + plan.obligations + plan.extra;
    if (spent > budget)
      return { kind: "over", excess: spent - budget } as const;
    if (projection && (projection.margin < 0 || projection.close < 0))
      return {
        kind: "forecast",
        budget: projection.margin < 0,
        gap: projection.margin < 0 ? -projection.margin : -projection.close,
      } as const;
    if (nearLimit(wants, plan.wants))
      return { kind: "limit", wants, limit: plan.wants } as const;
    const missing = savingsGap(plan.savings, a.savings);
    if (plan.savings > 0 && missing > 0)
      return {
        kind: "save",
        missing,
        covered: balance - due >= missing,
      } as const;
    if (
      a.rows.some(
        (r) => r.kind === "income" && isSalary(r.name) && r.cents > 0,
      ) &&
      spent === 0 &&
      a.savings === 0
    )
      return { kind: "salary" } as const;
  }
  if (unclassified) return { kind: "classify", count: unclassified } as const;
  if (!plan) return { kind: "setup" } as const;
  if (plan.savings > 0 && a.savings >= plan.savings)
    return { kind: "done" } as const;
  return { kind: "review" } as const;
}
export type Advice = ReturnType<typeof recommend>;

const URGENT: Advice["kind"][] = [
  "shortfall",
  "overdue",
  "batch",
  "credit",
  "over",
  "forecast",
  "setup",
];
/** Home only interrupts for what needs action; Plan and Tasks cover the rest. */
export const isUrgent = (advice: Pick<Advice, "kind">) =>
  URGENT.includes(advice.kind);
