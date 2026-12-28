import { Meter } from "./plan-card";
import { planNav } from "@/i18n/plan-nav";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Pencil, CalendarDays, ChevronDown } from "lucide-react";
import { getDictionary, getLocale, getLocalHref } from "@/i18n/server";
import { formatMoney } from "@/lib/money";
import { dateLocale, fromISODate } from "@/lib/dates";
import { getSummary } from "@/lib/data";
import { available, type Plan, type payPeriod } from "@/lib/pay-plan";
import { pace, comparisonWindow } from "@/lib/plan-pace";
import { PurchasePreview } from "./purchase-preview";

type Period = ReturnType<typeof payPeriod>;
type Props = {
  plan: Plan;
  period: Period;
  today: string;
  result: ReturnType<typeof available>;
  options: { id: string; name: string; emoji: string }[];
  reason: string | null;
  spent: number;
  budget: number;
};

async function Comparison({
  plan,
  period,
  today,
}: Pick<Props, "plan" | "period" | "today">) {
  const [{ planView: v, pay: t, report }, locale] = await Promise.all([
    getDictionary(),
    getLocale(),
  ]);
  const window = comparisonWindow(today, period, plan);
  const load = async (range: { from: string; to: string }) => {
    const rows = await getSummary(plan.list_id, range);
    return {
      recorded: rows.some((r) => r.currency === plan.currency),
      spent: available(plan, [], rows, []).spent,
    };
  };
  const data = await Promise.all([
    load(window.current),
    load(window.previous),
  ]).catch(() => null);
  if (!data)
    return <p className="text-sm text-muted-foreground">{v.unavailable}</p>;
  const [current, previous] = data;
  const delta = current.spent - previous.spent;
  const money = (n: number) => formatMoney(n, plan.currency, locale);
  return (
    <div className="border-t pt-4 text-sm">
      <h3 className="font-extrabold">{v.compare}</h3>
      {previous.recorded ? (
        <>
          <p className="mt-1 font-bold">
            {delta === 0
              ? v.same
              : money(Math.abs(delta)) + " " + (delta > 0 ? v.more : v.less)}
          </p>
          <p className="mt-1 text-muted-foreground">
            {window.days === 1 ? v.first : v.matched + " · " + window.days}
          </p>
          <div className="mt-2 flex flex-wrap justify-between gap-2">
            <span>
              {t.title} · {money(current.spent)}
            </span>
            <span>
              {report.previous} · {money(previous.spent)}
            </span>
          </div>
        </>
      ) : (
        <p className="mt-1 text-muted-foreground">{v.noData}</p>
      )}
    </div>
  );
}

export async function PlanOverview({
  plan,
  period,
  today,
  result,
  options,
  reason,
  spent,
  budget,
}: Props) {
  const [{ planView: v, pay: t, planDesign: d }, locale, to] =
    await Promise.all([getDictionary(), getLocale(), getLocalHref()]);
  const money = (n: number) => formatMoney(n, plan.currency, locale);
  const date = (s: string) =>
    fromISODate(s).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
    });
  const { daily, days, status } = pace(
    today,
    period,
    result.remaining,
    result.spent,
    plan.wants,
    plan.currency,
  );
  const n = planNav[locale];
  const used = plan.wants
    ? Math.round((result.spent * 100) / plan.wants)
    : null;
  const categories = result.caps.map((c) => ({
    ...c,
    name: options.find((o) => o.id === c.id)?.name ?? "",
  }));
  const parts = [
    ["obligations", t.obligations, plan.obligations, "#5540c8"],
    ["needs", t.needs, plan.needs, "#9280ef"],
    ["wants", t.wants, plan.wants, "#3e8ec4"],
    ["savings", t.savings, plan.savings, "#219b85"],
    ["extra", t.extra, plan.extra, "#ce8542"],
    [null, v.buffer, result.buffer, "#ada9bf"],
  ] as const;
  return (
    <section className="min-w-0 wrap-anywhere">
      <div className="plan-budget-main">
        <div>
          <div className="plan-purple">
            <div className="plan-line">
              <CalendarDays size={18} />
              {n.spent}
            </div>
            <strong>{money(spent)}</strong>
            <Meter value={spent} target={budget} />
            <div className="plan-between">
              {n.of} {money(budget)}
              <b>
                {budget ? d.used(Math.round((spent * 100) / budget)) : n.na}
              </b>
            </div>
            <div className="plan-dates">
              {n.close} · {date(period.end)}
              <b>
                {t.next} · {date(period.to)}
              </b>
            </div>
          </div>
          <div className="plan-tools">
            {" "}
            <PurchasePreview
              key={period.from + plan.currency}
              currency={plan.currency}
              remaining={result.remaining}
              categories={categories}
            />
          </div>
        </div>
        <div>
          <div className="plan-between plan-sub">
            <h2>{v.split}</h2>
            <Link
              className="flex min-h-11 items-center gap-1 font-bold text-primary"
              href={to("/plan/edit")}
              aria-label={t.edit}
            >
              <Pencil size={16} />
              {n.edit}
            </Link>
          </div>
          <div className="plan-between border-b pb-2">
            {n.forecast}
            <b>{money(plan.income)}</b>
          </div>
          <dl>
            {parts.map(([field, name, amount, color]) => (
              <div
                key={name}
                className="relative flex min-h-11 flex-wrap items-center justify-between gap-1 text-sm"
              >
                <dt className="flex items-center gap-2">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  {field ? (
                    <Link
                      prefetch={false}
                      href={to("/plan/edit") + "?field=" + field}
                      className="after:absolute after:inset-0 hover:text-primary"
                    >
                      {name}
                    </Link>
                  ) : (
                    name
                  )}
                </dt>
                <dd className="ml-auto flex items-center gap-1 font-bold">
                  {money(amount)}
                  {field ? (
                    <ChevronRight className="text-muted-foreground" size={16} />
                  ) : (
                    <span className="w-4" />
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="plan-tools">
        <details className="group mb-2 border-t text-sm">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between font-bold text-primary [&::-webkit-details-marker]:hidden">
            {n.caps}
            <ChevronDown className="group-open:rotate-180" size={17} />
          </summary>
          <p className="mb-2 text-muted-foreground">{t.explanation}</p>
          {categories.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap justify-between gap-2 py-1"
            >
              <span>{c.name}</span>
              <b>{c.left === null ? t.noCap : money(c.left)}</b>
            </div>
          ))}
        </details>
        <details className="border-t">
          <summary>{n.compare}</summary>
          <Suspense fallback={null}>
            <Comparison plan={plan} period={period} today={today} />
          </Suspense>
        </details>
        <details className="border-t">
          <summary>{n.pace}</summary>{" "}
          <p className="mt-2 text-sm font-semibold">
            {result.remaining < 0 ? d.over : v.until + " " + date(period.end)}
          </p>
          <strong className="block text-lg leading-tight font-extrabold tracking-tight">
            {result.remaining < 0 ? "+" : ""}
            {money(Math.abs(result.remaining))}
          </strong>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{
                width: Math.min(100, used ?? (result.spent ? 100 : 0)) + "%",
              }}
            />
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-1 text-sm">
            <span>
              {t.spent} {money(result.spent)} / {money(plan.wants)}
            </span>
            {used !== null && <span>{d.used(used)}</span>}
          </div>
          <div className="mt-4 border-t border-border pt-3">
            {result.remaining > 0 ? (
              <>
                <p className="text-lg font-extrabold">
                  {money(daily)} {v.perDay} · {days}{" "}
                  {days === 1 ? v.day : v.days}
                </p>
                <p className="text-sm">
                  {v.estimate} · {v[status]}
                </p>
              </>
            ) : (
              <p>
                {v[status]} · {t.next} {date(period.to)}
              </p>
            )}
            {reason && <p className="mt-1 text-sm">{reason}</p>}
          </div>
        </details>
      </div>
    </section>
  );
}
