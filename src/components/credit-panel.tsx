import Link from "next/link";
import { PlanCard } from "./plan-card";
import { planNav } from "@/i18n/plan-nav";
import { amortize } from "@/lib/credits";
import { formatMoney, toCents } from "@/lib/money";
import { getLocalHref, getLocale } from "@/i18n/server";
import { CalendarDays } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/i18n/server";
import type { Payment } from "@/lib/credits";
import { CreditTracker } from "./credit-tracker";

export async function CreditPanel({
  listId,
  currency,
  today,
  compact = false,
}: {
  listId: string;
  currency: string;
  today: string;
  compact?: boolean;
}) {
  const db = await createClient();
  const errorMessage = <p role="alert">{(await getDictionary()).loan.error}</p>;
  const plans = await db
    .from("credit_plans")
    .select("*")
    .eq("list_id", listId)
    .eq("currency", currency)
    .order("name");
  if (plans.error) return errorMessage;
  const locale = await getLocale(),
    n = planNav[locale],
    to = await getLocalHref();
  const money = (v: number) => formatMoney(v, currency, locale);
  if (!plans.data.length)
    return compact ? (
      <PlanCard href={to("/plan/credits")} type="credits" title={n.credits}>
        <p>{n.empty}</p>
      </PlanCard>
    ) : (
      <div className="plan-box">
        <p>{n.empty}</p>
        <Link
          href={to("/recurring")}
          className="block py-3 font-bold text-primary"
        >
          {n.manage} ›
        </Link>
      </div>
    );
  const ids = plans.data.flatMap((p) => (p.rule_id ? [p.rule_id] : []));
  const rules = ids.length
    ? await db
        .from("recurring_transactions")
        .select("id,next_run,end_date")
        .eq("list_id", listId)
        .eq("currency", currency)
        .in("id", ids)
    : { data: [], error: null };
  if (rules.error) return errorMessage;
  const loans = plans.data.map((p) => {
    const rule = rules.data.find((r) => r.id === p.rule_id);
    return {
      ...p,
      next:
        rule && (!rule.end_date || rule.end_date >= rule.next_run)
          ? rule.next_run
          : null,
    };
  });
  const payments: Payment[] = [];
  for (;;) {
    const { data, error } = await db
      .rpc("credit_activity", {
        p_list: listId,
        p_currency: currency,
        p_today: today,
      })
      .order("day")
      .order("tx")
      .range(payments.length, payments.length + 499);
    if (error) return errorMessage;
    payments.push(...data);
    if (data.length < 500) break;
  }
  if (compact) {
    const results = loans
      .map((loan) => ({
        ...loan,
        remaining: amortize(
          loan.principal,
          payments.filter((p) => p.credit === loan.name),
        ).remaining,
      }))
      .filter((l) => l.remaining > 0);
    const due = results
      .filter((l) => l.next)
      .sort((a, b) => a.next!.localeCompare(b.next!))[0];
    return (
      <PlanCard href={to("/plan/credits")} type="credits" title={n.credits}>
        <div className="plan-between">
          {n.active} · {results.length}
          <b>{money(results.reduce((s, l) => s + l.remaining, 0))}</b>
        </div>
        {due?.next && (
          <small className="plan-between">
            <CalendarDays size={16} />
            {n.payment} ·{" "}
            {new Date(due.next + "T12:00:00").toLocaleDateString(locale, {
              day: "numeric",
              month: "short",
            })}
            <b>{money(toCents(due.installment))}</b>
          </small>
        )}
      </PlanCard>
    );
  }
  return <CreditTracker loans={loans} payments={payments} />;
}
