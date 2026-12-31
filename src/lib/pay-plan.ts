import { z } from "zod";
import type { Tables } from "./supabase/database.types";
import type { SummaryRow, Category } from "./data";
import { toISODate } from "./parser";
import { spentByCategory } from "./budgets";

export type Plan = Tables<"pay_plans">;
export const amounts = [
  "income",
  "obligations",
  "needs",
  "savings",
  "extra",
  "wants",
] as const;
const amount = z.int().min(0).max(999999999999);
export const planSchema = z
  .object({
    first_day: z.int().min(1).max(27),
    second_day: z.int().min(2).max(31),
    income: amount.min(1),
    obligations: amount,
    needs: amount,
    savings: amount,
    extra: amount,
    wants: amount,
    categories: z
      .array(z.uuid())
      .min(1)
      .max(200)
      .refine((ids) => new Set(ids).size === ids.length),
  })
  .refine((p) => p.first_day < p.second_day && margin(p) >= 0);
export function margin(p: Pick<Plan, (typeof amounts)[number]>) {
  return p.income - p.obligations - p.needs - p.savings - p.extra - p.wants;
}
/** Personal loans use unassigned money first, then discretionary money. */
export function afterCommitments(
  p: Pick<Plan, (typeof amounts)[number]>,
  r: ReturnType<typeof available>,
  due: number,
) {
  return {
    ...r,
    remaining: Math.min(r.remaining, p.wants - r.spent + r.buffer - due),
    buffer: Math.max(0, r.buffer - due),
  };
}
export function payPeriod(
  now: Date,
  p: Pick<Plan, "first_day" | "second_day">,
) {
  const y = now.getFullYear(),
    m = now.getMonth();
  const dates = [m - 1, m, m + 1].flatMap((month) =>
    [p.first_day, p.second_day].map(
      (day) =>
        new Date(y, month, Math.min(day, new Date(y, month + 1, 0).getDate())),
    ),
  );
  const i = dates.findIndex((d) => d > now);
  const end = new Date(dates[i]);
  end.setDate(end.getDate() - 1);
  return {
    from: toISODate(dates[i - 1]),
    to: toISODate(dates[i]),
    end: toISODate(end),
  };
}

export function available(
  p: Plan,
  categories: Pick<Category, "id" | "budgetCents">[],
  period: SummaryRow[],
  month: SummaryRow[],
) {
  const selected = new Set(p.categories);
  const eligible = (r: SummaryRow) =>
    r.currency === p.currency &&
    r.kind === "expense" &&
    !!r.categoryId &&
    selected.has(r.categoryId);
  const spent = period
    .filter(eligible)
    .reduce((sum, r) => sum + r.amountCents, 0);
  const monthly = spentByCategory(month.filter(eligible));
  const caps = categories
    .filter((c) => selected.has(c.id))
    .map((c) => ({
      id: c.id,
      left:
        c.budgetCents === null ? null : c.budgetCents - (monthly[c.id] ?? 0),
    }));
  // Un tope individual agotado no consume el saldo de otras categorías.
  const capacity = caps.reduce(
    (sum, c) => sum + (c.left === null ? Infinity : Math.max(0, c.left)),
    0,
  );
  const monthlyLeft =
    2 * p.wants - Object.values(monthly).reduce((a, b) => a + b, 0);
  const remaining = Math.min(p.wants - spent, monthlyLeft, capacity);
  const cap =
    remaining === p.wants - spent
      ? null
      : remaining === monthlyLeft
        ? "monthly"
        : "categories";
  return { spent, remaining, buffer: margin(p), cap, caps };
}
