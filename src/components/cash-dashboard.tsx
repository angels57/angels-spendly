import { getPersonal } from "@/lib/personal-data";
import { cashFlow, commitments, outstanding } from "@/lib/personal";
import { outlook } from "@/lib/outlook";
import { recommend } from "@/lib/home-assistant";
import { toCents } from "@/lib/money";
import { homeSummary } from "@/lib/home-summary";
import { cashLabels } from "@/i18n/cash";
import {
  getCategories,
  getSummary,
  getPayPlan,
  getCurrentUser,
} from "@/lib/data";
import {
  afterCommitments,
  available,
  payPeriod,
  planSchema,
} from "@/lib/pay-plan";
import { activitySchema, shift } from "@/lib/period-report";
import { toISODate } from "@/lib/parser";
import { createClient } from "@/lib/supabase/server";
import type { CurrencyCode } from "@/lib/money";
import { CashView } from "./cash-view";
import { getLocale } from "@/i18n/server";

export async function CashDashboard({
  firstUse,
  list,
  now,
  children,
}: {
  firstUse: boolean;
  children: React.ReactNode;
  list: { id: string; currency: CurrencyCode };
  now: Date;
}) {
  const data = await dashboardData(list, now);
  if (!data)
    return (
      <>
        <p role="alert">{cashLabels[await getLocale()].load}</p>
        {children}
      </>
    );
  const {
    advice,
    period,
    dues,
    anchor,
    opening,
    totals,
    today,
    summary,
    m,
    start,
    p,
    savings,
  } = data;
  return (
    <CashView
      personal={data.personal}
      firstUse={firstUse}
      insights={data.insights}
      advice={advice}
      end={period?.end}
      history={children}
      currency={list.currency}
      today={today}
      totals={totals}
      anchor={anchor ? { date: anchor.confirmed_on, opening } : undefined}
      month={summary(m, start)}
      pay={p && period ? summary(p, period.from) : null}
      payday={period?.to}
      dues={dues?.data ?? []}
      savings={savings}
      wantsLeft={data.wantsLeft}
    />
  );
}

export async function dashboardData(
  list: { id: string; currency: CurrencyCode },
  now: Date,
) {
  const [db, plan, locale, user] = await Promise.all([
    createClient(),
    getPayPlan(list.id, list.currency),
    getLocale(),
    getCurrentUser(),
  ]);
  const args = { p_list: list.id, p_currency: list.currency };
  const today = toISODate(now),
    start = today.slice(0, 8) + "01";
  const { data: anchor, error: anchorError } = await db
    .from("cash_checks")
    .select("confirmed_on,daviplata,nequi,cash,baseline")
    .match({ user_id: user.id, list_id: list.id, currency: list.currency })
    .lte("confirmed_on", today)
    .maybeSingle();
  if (anchorError) return null;
  const valid = planSchema.safeParse(plan.data).data;
  const period = valid ? payPeriod(now, valid) : null;
  const activity = (from: string) =>
    db.rpc("period_activity", { ...args, p_from: from, p_to: shift(today, 1) });
  const until = period?.to ?? shift(today, 8);
  const [history, month, pay, dues, rules, loans, movements, categories] =
    await Promise.all([
      getSummary(list.id, { from: anchor?.confirmed_on, to: shift(today, 1) }),
      activity(start),
      period ? activity(period.from) : null,
      db.rpc("home_dues", { ...args, p_payday: until }),
      db
        .from("recurring_transactions")
        .select("id,amount,note,next_run,end_date,credit_reminder")
        .eq("list_id", list.id)
        .eq("currency", list.currency)
        .eq("kind", "expense")
        .lte("next_run", until)
        .order("next_run"),
      db
        .from("credit_plans")
        .select("name,rule_id")
        .eq("list_id", list.id)
        .eq("currency", list.currency),
      db
        .from("transactions")
        .select(
          "occurred_on,kind,amount,category_id,recurring_id,agenda_due,categories(name)",
          {
            count: "exact",
          },
        )
        .eq("list_id", list.id)
        .eq("currency", list.currency)
        .gte(
          "occurred_on",
          period && period.from < shift(today, -13)
            ? period.from
            : shift(today, -13),
        )
        .lte("occurred_on", today),
      valid ? getCategories(list.id).catch(() => null) : null,
    ]);
  const m = activitySchema.safeParse(month.data).data,
    p = activitySchema.safeParse(pay?.data).data;
  if (
    plan.error ||
    !m ||
    dues?.error ||
    rules.error ||
    loans.error ||
    (period && !p)
  )
    return null;
  const summary = (a: typeof m, from: string) => ({
    from,
    income: a.rows.reduce((n, r) => n + (r.kind === "income" ? r.cents : 0), 0),
    expenses: a.rows.reduce(
      (n, r) => n + (r.kind === "expense" ? r.cents : 0),
      0,
    ),
  });
  const totals = homeSummary(history, list.currency);
  const opening = anchor
    ? anchor.daviplata + anchor.nequi + anchor.cash - anchor.baseline
    : 0;
  const personal = await getPersonal(list.id, list.currency);
  totals.balanceCents +=
    opening + cashFlow(personal ?? [], today, anchor?.confirmed_on);
  for (const loan of personal ?? []) {
    if (loan.borrowed && loan.due && loan.due < until && outstanding(loan) > 0)
      dues.data.push({
        label: loan.person,
        day: loan.due,
        cents: outstanding(loan),
      });
  }
  dues.data.sort((a, b) => a.day.localeCompare(b.day));
  const savings =
    valid && valid.savings > 0 && p
      ? Math.max(0, valid.savings - p.savings)
      : 0;
  const spending = (a: typeof m) =>
    a.rows.map((r) => ({
      kind: r.kind,
      categoryId: r.category_id,
      currency: list.currency,
      amountCents: r.cents,
      count: r.entries,
    }));
  // The same figure Budget shows as available for discretionary spending.
  const wantsLeft =
    plan.data && categories && period && p
      ? afterCommitments(
          plan.data,
          available(plan.data, categories, spending(p), spending(m)),
          commitments(personal ?? [], period).total,
        ).remaining
      : null;
  const credits = (rules.data ?? []).flatMap((rule) => {
    const loan = loans.data?.find((l) => l.rule_id === rule.id);
    if (
      (!loan && !rule.credit_reminder) ||
      (rule.end_date && rule.next_run > rule.end_date)
    )
      return [];
    return [
      {
        day: rule.next_run,
        cents: toCents(rule.amount),
        linked: !!loan,
        label: loan?.name || rule.note?.trim() || cashLabels[locale].payment,
      },
    ];
  });
  const insights =
    movements.data && movements.data.length === movements.count
      ? outlook(
          today,
          movements.data,
          totals.balanceCents,
          dues.data,
          valid && period && p
            ? { plan: valid, period, activity: p }
            : undefined,
        )
      : null;
  const advice = recommend({
    projection: insights?.projection,
    today,
    balance: totals.balanceCents,
    dues: dues.data,
    credits,
    activity: p ?? m,
    plan: valid ?? null,
  });
  return {
    personal,
    insights,
    advice,
    period,
    dues,
    anchor,
    opening,
    totals,
    today,
    summary,
    m,
    start,
    p,
    savings,
    wantsLeft,
  };
}
