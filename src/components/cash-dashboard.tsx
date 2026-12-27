import { homeSummary } from "@/lib/home-summary";
import { cashLabels } from "@/i18n/cash";
import { getSummary, getPayPlan } from "@/lib/data";
import { payPeriod, planSchema } from "@/lib/pay-plan";
import { activitySchema, shift } from "@/lib/period-report";
import { toISODate } from "@/lib/parser";
import { createClient } from "@/lib/supabase/server";
import type { CurrencyCode } from "@/lib/money";
import { CashView } from "./cash-view";
import { getLocale } from "@/i18n/server";

export async function CashDashboard({
  list,
  now,
}: {
  list: { id: string; currency: CurrencyCode };
  now: Date;
}) {
  const [db, plan, locale] = await Promise.all([
    createClient(),
    getPayPlan(list.id, list.currency),
    getLocale(),
  ]);
  const args = { p_list: list.id, p_currency: list.currency };
  const today = toISODate(now),
    start = today.slice(0, 8) + "01";
  const valid = planSchema.safeParse(plan.data).data;
  const period = valid ? payPeriod(now, valid) : null;
  const activity = (from: string) =>
    db.rpc("period_activity", { ...args, p_from: from, p_to: shift(today, 1) });
  const [history, month, pay, dues] = await Promise.all([
    getSummary(list.id, { to: shift(today, 1) }),
    activity(start),
    period ? activity(period.from) : null,
    period ? db.rpc("home_dues", { ...args, p_payday: period.to }) : null,
  ]);
  const m = activitySchema.safeParse(month.data).data,
    p = activitySchema.safeParse(pay?.data).data;
  if (plan.error || !m || dues?.error || (period && !p))
    return <p role="alert">{cashLabels[locale].load}</p>;
  const summary = (a: typeof m, from: string) => ({
    from,
    income: a.rows.reduce((n, r) => n + (r.kind === "income" ? r.cents : 0), 0),
    expenses: a.rows.reduce(
      (n, r) => n + (r.kind === "expense" ? r.cents : 0),
      0,
    ),
  });
  const totals = homeSummary(history, list.currency);
  return (
    <CashView
      currency={list.currency}
      today={today}
      totals={totals}
      month={summary(m, start)}
      pay={p && period ? summary(p, period.from) : null}
      payday={period?.to}
      dues={dues?.data ?? []}
      savings={valid && p ? Math.max(0, valid.savings - p.savings) : 0}
    />
  );
}
