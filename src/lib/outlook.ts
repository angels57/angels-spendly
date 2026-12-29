import { shift, type Activity } from "./period-report";
import { purchaseCents } from "./plan-pace";
import { toCents } from "./money";
import type { Locale } from "@/i18n/config";
import type { Plan } from "./pay-plan";

type Movement = {
  amount: number;
  kind: string;
  occurred_on: string;
  category_id: string | null;
  recurring_id: string | null;
  agenda_due: string | null;
};
type Period = { from: string; to: string };
export function outlook(
  today: string,
  rows: Movement[],
  balance: number,
  dues: { day: string; cents: number }[],
  context?: {
    plan: Omit<Plan, "list_id" | "currency">;
    period: Period;
    activity: Activity;
  },
) {
  const start = shift(today, -6),
    prior = shift(today, -13);
  const week = { income: 0, expense: 0, count: 0 },
    previous = { ...week };
  let variable = 0,
    spent = 0;
  const flexible = new Map<string, number>();
  const groups = new Map<string, string>();
  const fixed = new Set<string>();
  for (const row of context?.activity.rows ?? []) {
    if (row.kind !== "expense") continue;
    spent += row.cents;
    if (!row.category_id) continue;
    if (row.bucket === "obligations" || row.bucket === "extra")
      fixed.add(row.category_id);
    else if (
      row.name &&
      (row.bucket === "needs" ||
        context?.plan.categories.includes(row.category_id))
    )
      groups.set(row.category_id, row.name);
  }
  for (const row of rows) {
    if (row.occurred_on > today) continue;
    const cents = toCents(row.amount);
    if (row.occurred_on >= prior) {
      const bucket = row.occurred_on >= start ? week : previous;
      bucket.count++;
      bucket[row.kind === "expense" ? "expense" : "income"] += cents;
    }
    const id = row.category_id;
    if (
      !context ||
      row.occurred_on < context.period.from ||
      row.kind !== "expense" ||
      row.recurring_id ||
      row.agenda_due ||
      !id ||
      fixed.has(id) ||
      !groups.has(id)
    )
      continue;
    variable += cents;
    if (context.plan.categories.includes(id))
      flexible.set(id, (flexible.get(id) ?? 0) + cents);
  }
  const top = [...flexible].sort((a, b) => b[1] - a[1])[0];
  const opportunity = top
    ? {
        name: groups.get(top[0])!,
        amount: top[1],
        cut: Math.round(top[1] / 10),
      }
    : null;
  const common = { week, previous, start, prior, opportunity };
  if (!context) return { ...common, projection: null };
  const { plan, period } = context;
  const elapsed = 1 + (Date.parse(today) - Date.parse(period.from)) / 86400000;
  const remaining = (Date.parse(period.to) - Date.parse(today)) / 86400000 - 1;
  const due = dues.reduce(
    (sum, d) => sum + (d.day < period.to ? d.cents : 0),
    0,
  );
  const trend =
    elapsed >= 3 && remaining > 0
      ? Math.round((variable * remaining) / elapsed)
      : 0;
  const budget = plan.needs + plan.wants + plan.obligations + plan.extra;
  const margin = budget - spent - due - trend;
  return {
    ...common,
    projection: {
      due,
      trend,
      margin,
      close: balance - due - trend,
      limited: elapsed < 3 && remaining > 0,
      payday: period.to,
    },
  };
}
export type Outlook = ReturnType<typeof outlook>;
export function simulate(question: string, currency: string, locale: Locale) {
  const raw = question
    .trim()
    .replace(/^(?:¿?puedo (?:gastar|comprar por)|can i spend)\s+/i, "")
    .replace(/^\$\s*/, "")
    .replace(/\?$/, "")
    .trim();
  return purchaseCents(raw, currency, locale);
}
