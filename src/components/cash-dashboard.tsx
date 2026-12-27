import { cashLabels } from "@/i18n/cash";
import { getCurrentUser, getPayPlan } from "@/lib/data";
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
  const [db, user, plan, locale] = await Promise.all([
    createClient(),
    getCurrentUser(),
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
  const [check, month, pay, dues] = await Promise.all([
    db
      .from("cash_checks")
      .select("*")
      .match({ user_id: user.id, list_id: list.id, currency: list.currency })
      .maybeSingle(),
    activity(start),
    period ? activity(period.from) : null,
    period ? db.rpc("home_dues", { ...args, p_payday: period.to }) : null,
  ]);
  const snapshot = check.data;
  const flow = snapshot
    ? await db.rpc("home_flow", {
        ...args,
        p_from: snapshot.confirmed_on,
        p_today: today,
      })
    : null;
  const m = activitySchema.safeParse(month.data).data,
    p = activitySchema.safeParse(pay?.data).data;
  if (
    plan.error ||
    check.error ||
    flow?.error ||
    !m ||
    dues?.error ||
    (period && !p)
  )
    return <p role="alert">{cashLabels[locale].load}</p>;
  const summary = (a: typeof m, from: string) => ({
    from,
    income: a.rows.reduce((n, r) => n + (r.kind === "income" ? r.cents : 0), 0),
    expenses: a.rows.reduce(
      (n, r) => n + (r.kind === "expense" ? r.cents : 0),
      0,
    ),
  });
  const balance =
    snapshot && flow?.data != null
      ? snapshot.daviplata +
        snapshot.nequi +
        snapshot.cash +
        flow.data -
        snapshot.baseline
      : null;
  return (
    <CashView
      listId={list.id}
      currency={list.currency}
      today={today}
      balance={balance}
      checked={snapshot?.confirmed_on}
      month={summary(m, start)}
      pay={p && period ? summary(p, period.from) : null}
      payday={period?.to}
      dues={dues?.data ?? []}
      savings={valid && p ? Math.max(0, valid.savings - p.savings) : 0}
    />
  );
}
