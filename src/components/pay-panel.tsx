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
      <section className="space-y-3 rounded-2xl border bg-card p-4 text-sm shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <h2 className="font-bold">{t.title}</h2>
          {period && (
            <span className="text-muted-foreground">
              {date(period.from)} – {date(period.end)}
            </span>
          )}
        </div>
        {result && plan && period ? (
          <>
            <div>
              <div className="text-muted-foreground">
                {result.remaining < 0 ? d.over : t.left}
              </div>
              <strong
                className={
                  result.remaining < 0
                    ? "text-2xl text-destructive"
                    : "text-2xl text-primary"
                }
              >
                {result.remaining < 0 ? "+" : ""}
                {money(Math.abs(result.remaining))}
              </strong>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={
                    result.spent > plan.wants
                      ? "h-full bg-destructive"
                      : "h-full bg-primary"
                  }
                  style={{
                    width:
                      Math.min(
                        100,
                        (100 * result.spent) / Math.max(plan.wants, 1),
                      ) + "%",
                  }}
                />
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-1 text-xs">
                <span>
                  {t.spent} {money(result.spent)} / {money(plan.wants)}
                </span>
                <span>
                  {t.next} {date(period.to)}
                </span>
              </div>
            </div>
            {reason && <p>{reason}</p>}
            <div className="flex justify-between gap-2 border-t pt-2">
              <span>{d.buffer}</span>
              <b>{money(result.buffer)}</b>
            </div>
            <details>
              <summary className="min-h-11 cursor-pointer py-3 text-muted-foreground">
                {t.details}
              </summary>
              <p className="my-2">{t.explanation}</p>
              {result.caps.map((c) => (
                <div key={c.id} className="flex justify-between gap-2">
                  <span>{options.find((o) => o.id === c.id)?.name}</span>
                  <span>{c.left === null ? t.noCap : money(c.left)}</span>
                </div>
              ))}
            </details>
          </>
        ) : (
          <p className="text-muted-foreground">{plan ? t.invalid : t.intro}</p>
        )}
        <Link
          href={to("/plan/edit")}
          className="flex min-h-12 items-center justify-center rounded-xl bg-primary font-semibold text-primary-foreground"
        >
          {plan ? t.edit : t.setup}
        </Link>
      </section>
      <CreditPanel listId={listId} currency={currency} today={today} />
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
    </>
  );
}
