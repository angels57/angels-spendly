import { z } from "zod";
import { fromISODate } from "./dates";
import { toISODate } from "./parser";
import { margin, payPeriod, planSchema, type Plan } from "./pay-plan";

export const activitySchema = z.object({
  rows: z.array(
    z.object({
      kind: z.enum(["expense", "income"]),
      category_id: z.string().nullable(),
      name: z.string().nullable(),
      bucket: z.enum(["needs", "extra", "obligations"]).nullable(),
      cents: z.int(),
      entries: z.int(),
    }),
  ),
  savings: z.int(),
  reserve: z.int(),
  foreignCount: z.int(),
  earliest: z.string().nullable(),
});
export type Activity = z.infer<typeof activitySchema>;
export const expenseGroups = [
  "obligations",
  "needs",
  "wants",
  "extra",
  "other",
] as const;
export function summarize(plan: Plan, a: Activity) {
  const actual = {
    income: 0,
    obligations: 0,
    needs: 0,
    wants: 0,
    extra: 0,
    other: 0,
    savings: a.savings,
  };
  const groups = a.rows.map((r) => {
    const group =
      r.kind === "income"
        ? "income"
        : r.bucket === "obligations" || r.bucket === "extra"
          ? r.bucket
          : r.category_id && plan.categories.includes(r.category_id)
            ? "wants"
            : (r.bucket ?? "other");
    actual[group] += r.cents;
    return { ...r, group };
  });
  const spent = expenseGroups.reduce((s, k) => s + actual[k], 0);
  const budget = plan.obligations + plan.needs + plan.wants + plan.extra;
  const cash = actual.income - spent - a.savings - a.reserve;
  return { actual, groups, spent, budget, cash, plannedCash: margin(plan) };
}
export function shift(iso: string, days: number) {
  const date = fromISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}
export type Version = { effective_on: string; snapshot: unknown };
// Avanzar hacia atrás desde el cobro actual. Se respeta el límite del
// periodo siguiente aunque se cambien los días de pago.
export function periodAt(
  today: string,
  offset: number,
  current: Plan,
  versions: Version[],
) {
  let end = today;
  for (let i = 0; ; i++) {
    const version = versions.find((v) => v.effective_on <= end);
    const saved = planSchema.safeParse(
      version?.snapshot ?? versions.at(-1)?.snapshot,
    );
    const plan = !i || !saved.success ? current : { ...current, ...saved.data };
    const period = payPeriod(fromISODate(end), plan);
    if (i === offset)
      return {
        plan,
        from: period.from,
        end,
        until: shift(end, 1),
        reference:
          !version ||
          !saved.success ||
          !versions.some((v) => v.effective_on <= period.from),
        scheduledEnd: i ? end : period.end,
      };
    end = shift(period.from, -1);
  }
}
