import { PlanOverview } from "./plan-overview";
import {
  getPayPlan,
  getSummary,
  type SummaryRow,
  type Category,
} from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { available, payPeriod, planSchema } from "@/lib/pay-plan";
import { getDictionary, getLocale, getLocalHref } from "@/i18n/server";
import { fromISODate, dateLocale } from "@/lib/dates";
import { CreditPanel } from "./credit-panel";
import { formatMoney } from "@/lib/money";
import { Pockets } from "./pockets";
import { margin } from "@/lib/pay-plan";
import { toISODate } from "@/lib/parser";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export async function PayPanel({
  listId,
  currency,
  now,
  categories,
  month,
  compact = false,
}: {
  listId: string;
  currency: string;
  now: Date;
  categories: Category[];
  month: SummaryRow[];
  compact?: boolean;
}) {
  const { data: plan, error } = await getPayPlan(listId, currency);
  const to = await getLocalHref();
  const { pay: t, pockets, planDesign: d } = await getDictionary();
  const locale = await getLocale();
  if (error)
    return (
      <div role="alert">
        {t.loadError}{" "}
        <a
          className="inline-flex min-h-11 items-center text-primary"
          href={to("/plan")}
        >
          {d.retry}
        </a>
      </div>
    );
  if (compact && !plan) return null;
  const options = categories
    .filter((c) => c.kind === "expense")
    .map(({ id, name, emoji }) => ({ id, name, emoji }));
  const valid =
    plan &&
    planSchema.safeParse(plan).success &&
    plan.categories.every((id) => options.some((c) => c.id === id));
  const period = valid ? payPeriod(now, plan) : null;
  const today = toISODate(now);
  const result =
    period && plan
      ? available(plan, categories, await getSummary(listId, period), month)
      : null;
  const date = (iso: string) =>
    fromISODate(iso).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
    });
  const money = (n: number) => formatMoney(n, currency, locale);
  const percent =
    result && plan && plan.wants
      ? Math.round((result.spent * 100) / plan.wants)
      : null;
  const reason =
    result?.cap === "categories"
      ? d.cap
      : result?.cap === "monthly"
        ? d.monthly
        : null;
  if (compact) {
    if (!result || !period)
      return (
        <Link
          href={to("/plan")}
          className="flex min-h-11 items-center font-semibold text-primary"
        >
          {t.invalid}
        </Link>
      );
    return (
      <Link
        href={to("/plan")}
        className="block space-y-2 border-b px-1 pb-4 text-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-1 font-bold">
          <span>{result.remaining < 0 ? d.over : t.left}</span>
          <strong
            className={
              "flex items-center gap-1 text-xl " +
              (result.remaining < 0 ? "text-destructive" : "")
            }
          >
            {result.remaining < 0 ? "+" : ""}
            {money(Math.abs(result.remaining))}
            <ChevronRight className="size-4" aria-hidden />
          </strong>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-primary/10">
          <div
            className="h-full rounded-full bg-primary"
            style={{
              width: Math.min(100, percent ?? (result.spent ? 100 : 0)) + "%",
            }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-1 text-muted-foreground">
          <span>
            {percent === null
              ? t.spent + " " + money(result.spent)
              : d.used(percent)}
          </span>
          <span>
            {t.next} · {date(period.to)}
          </span>
        </div>
        {reason && <p>{reason}</p>}
      </Link>
    );
  }
  const db = await createClient();
  const [debtPockets, summary] = await Promise.all([
    db
      .from("pockets")
      .select("id")
      .eq("list_id", listId)
      .eq("currency", currency)
      .eq("for_debt", true),
    db.rpc("pocket_summary", {
      p_list: listId,
      p_currency: currency,
      p_from: period?.from ?? today,
      p_to: period?.to ?? today,
    }),
  ]);
  return (
    <>
      {result && plan && period ? (
        <PlanOverview {...{ plan, period, result, options, reason, today }} />
      ) : (
        <section className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 className="font-bold">{t.title}</h2>
          <p className="text-muted-foreground">{plan ? t.invalid : t.intro}</p>
          <Link
            href={to("/plan/edit")}
            className="flex min-h-12 items-center justify-center rounded-xl bg-primary font-semibold text-primary-foreground"
          >
            {plan ? t.edit : t.setup}
          </Link>
        </section>
      )}
      <div id="credits">
        <CreditPanel listId={listId} currency={currency} today={today} />
      </div>
      <div id="goals">
        {" "}
        {summary.error || debtPockets.error ? (
          <p role="alert">{pockets.loadError}</p>
        ) : (
          <Pockets
            key={listId + currency}
            listId={listId}
            currency={currency}
            items={summary.data.map((p) => ({
              ...p,
              debt: debtPockets.data.some((d) => d.id === p.id),
            }))}
            allocation={
              valid
                ? {
                    planned: plan.savings,
                    extra: plan.extra,
                    buffer: margin(plan),
                  }
                : null
            }
          />
        )}
      </div>
    </>
  );
}
