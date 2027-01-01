import { shift, type Activity } from "./period-report";
import { findAmounts } from "./parser";
import { currencyDecimals, toCents } from "./money";
import type { Plan } from "./pay-plan";

type Movement = {
  categories?: { name: string } | null;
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
  const changes = new Map<
    string | null,
    { name: string | null; delta: number }
  >();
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
      if (row.kind === "expense") {
        const entry = changes.get(row.category_id) ?? {
          name: row.categories?.name ?? null,
          delta: 0,
        };
        entry.delta += bucket === week ? cents : -cents;
        changes.set(row.category_id, entry);
      }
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
  const drivers =
    week.count && previous.count
      ? [...changes.values()]
          .filter((x) => x.delta !== 0)
          .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
          .slice(0, 3)
      : [];
  const common = { drivers, week, previous, start, prior, opportunity };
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
      days: remaining + 1,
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
/** Reads the amount like quick entry, but only accepts one unambiguous figure. */
export function simulate(question: string, currency: string) {
  const all = findAmounts(question);
  const marked = all.filter((a) => a.marked);
  const [amount, other] = marked.length ? marked : all;
  if (
    !amount ||
    other ||
    amount.negative ||
    (amount.currency && amount.currency !== currency) ||
    (currencyDecimals(currency) === 0 && amount.cents % 100) ||
    amount.cents > 999_999_999_999
  )
    return null;
  return amount.cents;
}

// A cash shortfall comes first, then discretionary money, then the budget.
export function projectionStatus(
  cashAfterSavings: number,
  budgetLeft: number,
  wantsLeft = 0,
) {
  if (cashAfterSavings < 0) return "shortfall";
  if (wantsLeft < 0) return "overWants";
  return budgetLeft < 0 ? "overBudget" : "withinBudget";
}

/** Money moved to pockets. `flow` is the ledger without it (home_flow). */
export function setAside(ledger: number, flow: number) {
  return Math.max(0, ledger - flow);
}

/** Recorded money left until payday, from a balance without pockets. Bills due on payday use the next income. */
export function untilPayday(
  balance: number,
  dues: { day: string; cents: number }[],
  savings: number,
  payday: string,
) {
  const due = dues.reduce((n, d) => n + (d.day < payday ? d.cents : 0), 0);
  return { due, left: balance - due - savings };
}

export function closingMargin(
  close: number,
  savings: number,
  purchase: number,
): number {
  return close - savings - purchase;
}

// Restore the trend before dividing the remaining pool so variable spending is only counted once.
export function dailyPlan(
  p: NonNullable<Outlook["projection"]>,
  savings: number,
  purchase: number,
  currency: string,
) {
  const unit = currencyDecimals(currency) === 0 ? 100 : 1;
  const pool = Math.min(p.margin, p.close - savings) + p.trend - purchase;
  return {
    daily: Math.floor(Math.max(0, pool) / (p.days * unit)) * unit,
    gap: Math.max(0, -pool),
    cut: Math.min(p.trend, Math.max(0, p.trend - pool)),
  };
}

export type Upcoming = { label: string; day: string; cents: number };
export function runway(
  today: string,
  balance: number,
  savings: number,
  dues: Upcoming[],
  p: NonNullable<Outlook["projection"]>,
  purchase: number,
) {
  let pending = 0;
  const days = Array.from({ length: p.days }, (_, index) => {
    const day = shift(today, index);
    const bills = dues.filter(
      (d) => d.day === day || (index === 0 && d.day < today),
    );
    const due = bills.reduce((n, d) => n + d.cents, 0);
    pending += due;
    // Use cumulative rounding so the final day ties to the period projection.
    const trend =
      p.days === 1 ? 0 : Math.round((p.trend * index) / (p.days - 1));
    const close = balance - pending - trend - purchase;
    return {
      day,
      bills,
      due,
      close,
      protectedBalance: closingMargin(
        balance - pending - trend,
        savings,
        purchase,
      ),
    };
  });
  return {
    days,
    first: days.find((d) => d.protectedBalance < 0),
    last: days[days.length - 1],
    payday: dues.filter((d) => d.day === p.payday),
  };
}
