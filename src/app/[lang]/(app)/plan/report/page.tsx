import { GO, BACK, PageMotion } from "@/components/page-motion";
import type { Metadata } from "next";
import { savingsGap } from "@/lib/home-assistant";
import { Overview } from "@/components/tracking";
import { tracking } from "@/i18n/tracking";
import { workspaceText } from "@/i18n/workspace";
import { planNav } from "@/i18n/plan-nav";
import { spending } from "@/i18n/spending";
import { ScrollToHash } from "@/components/scroll-to-hash";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ArrowLeft } from "lucide-react";
import { getActiveList, getPayPlan } from "@/lib/data";
import { getDictionary, getLocale, getLocalHref } from "@/i18n/server";
import { dateLocale, fromISODate } from "@/lib/dates";
import { userNow } from "@/lib/today";
import { toISODate } from "@/lib/parser";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/money";
import {
  activitySchema,
  expenseGroups,
  periodAt,
  summarize,
} from "@/lib/period-report";
import { PlanSkeleton } from "@/components/skeletons";

type Params = { searchParams: Promise<{ period?: string }> };
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).report.title };
}

export default function ReportPage({ searchParams }: Params) {
  return (
    <PageMotion>
      <Suspense fallback={<PlanSkeleton />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </PageMotion>
  );
}
async function Report({ searchParams }: Params) {
  await connection();
  const [list, now, t, locale, to, params, db] = await Promise.all([
    getActiveList(),
    userNow(),
    getDictionary(),
    getLocale(),
    getLocalHref(),
    searchParams,
    createClient(),
  ]);
  const r = t.report;
  const offset =
    typeof params.period === "string" && /^\d{1,3}$/.test(params.period)
      ? Math.min(240, Number(params.period))
      : 0;
  const today = toISODate(now);
  const [active, history] = await Promise.all([
    getPayPlan(list.id, list.currency),
    db
      .from("plan_history")
      .select("effective_on,snapshot")
      .eq("list_id", list.id)
      .eq("currency", list.currency)
      .order("effective_on", { ascending: false }),
  ]);
  const cBack = tracking[locale].back;
  const back = (
    <Link
      transitionTypes={BACK}
      href={to("/plan")}
      className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary"
    >
      <ArrowLeft size={17} />
      {cBack}
    </Link>
  );
  const heading = (
    <>
      {back}
      <h1 className="text-2xl font-extrabold">{r.title}</h1>
    </>
  );
  const error = (
    <>
      {heading}
      <p role="alert">{r.fail}</p>
    </>
  );
  if (active.error || history.error) return error;
  if (!active.data)
    return (
      <>
        {heading}
        <Link
          className="flex min-h-11 items-center font-bold text-primary"
          href={to("/plan/edit")}
        >
          {r.noPlan}
        </Link>
      </>
    );
  const period = periodAt(today, offset, active.data, history.data);
  const planNow = active.data;
  const previous = Array.from({ length: 3 }, (_, i) =>
    periodAt(today, offset + i + 1, planNow, history.data),
  );
  const fetchActivity = async (range: typeof period) => {
    const { data, error } = await db.rpc("period_activity", {
      p_list: list.id,
      p_currency: list.currency,
      p_from: range.from,
      p_to: range.until,
    });
    if (error) return null;
    return activitySchema.safeParse(data).data;
  };
  const [activity, ...past] = await Promise.all(
    [period, ...previous].map(fetchActivity),
  );
  if (!activity) return error;
  const n = planNav[locale];
  const trend = past.flatMap((a, i) => {
    const range = previous[i];
    if (
      !a ||
      !activity.earliest ||
      activity.earliest > range.end ||
      offset + i >= 240
    )
      return [];
    const totals = summarize(range.plan, a);
    return [
      {
        range,
        index: offset + i + 1,
        spent: totals.spent,
        budget: totals.budget,
      },
    ];
  });
  const maxSpent = Math.max(
    1,
    ...trend.flatMap((item) => [item.spent, item.budget]),
  );
  const { plan } = period;
  const { actual, groups, spent, budget, cash, plannedCash } = summarize(
    plan,
    activity,
  );
  const older =
    !!activity.earliest && activity.earliest < period.from && offset < 240;
  const date = (iso: string) =>
    fromISODate(iso).toLocaleDateString(dateLocale(locale), {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const money = (c: number) => formatMoney(c, list.currency, locale);
  const c = tracking[locale],
    gap = budget - spent;
  const usage = budget
    ? Intl.NumberFormat(locale, {
        style: "percent",
        maximumFractionDigits: 1,
      }).format(spent / budget)
    : null;
  const missing = savingsGap(plan.savings, actual.savings);
  const signed = (c: number) => (c > 0 ? "+" : "") + money(c);
  const link = (n: number) => to("/plan/report") + (n ? "?period=" + n : "");
  const section = "space-y-3 rounded-2xl border bg-card p-4";
  const nav =
    "flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-primary";
  return (
    <div className="period-review tracking v4 space-y-4 pb-5 text-sm tabular-nums">
      <div className="v4-title">
        <Link transitionTypes={BACK} href={to("/plan")} aria-label={cBack}>
          <ArrowLeft />
        </Link>
        <h1 className="min-w-0 flex-1">{offset ? r.close : r.title}</h1>
        {offset ? (
          <Link
            className="inline-flex min-h-11 items-center font-semibold text-primary"
            transitionTypes={GO}
            href={link(0)}
          >
            {r.current}
          </Link>
        ) : (
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
            {r.live}
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        {older ? (
          <Link
            className={nav}
            aria-label={r.previous}
            transitionTypes={BACK}
            href={link(offset + 1)}
          >
            <ChevronLeft />
          </Link>
        ) : (
          <span className="size-11 shrink-0" />
        )}
        <div className="text-center font-bold">
          {date(period.from)} – {date(period.scheduledEnd)}
          {!offset && (
            <p className="text-xs font-normal text-muted-foreground">
              {r.through} {date(today)}
            </p>
          )}
        </div>
        {offset ? (
          <Link
            className={nav}
            aria-label={r.next}
            transitionTypes={GO}
            href={link(offset - 1)}
          >
            <ChevronRight />
          </Link>
        ) : (
          <span className="size-11 shrink-0" />
        )}
      </div>

      <Overview
        label={c.total}
        expense
        descriptionId={period.reference ? "report-reference" : undefined}
        value={money(spent)}
        note={
          usage
            ? usage + " " + n.of + " " + money(budget)
            : r.budget + " · " + money(budget)
        }
        metric={gap < 0 ? c.excess : gap === 0 ? c.equal : c.limit}
        amount={money(Math.abs(gap))}
      />
      <PageMotion key={offset}>
        {period.reference && (
          <p id="report-reference" className="text-sm text-muted-foreground">
            {r.reference}
          </p>
        )}
        <div className="v4-grid">
          <aside className="v4-side">
            <h2>
              {c.saved} ·{" "}
              {plan.savings
                ? Math.round((actual.savings * 100) / plan.savings) + "%"
                : n.na}
            </h2>
            <p className="mt-1 text-sm">
              {missing > 0
                ? c.missing + " " + money(missing)
                : r.savings + " · " + money(actual.savings)}
            </p>
            {!offset && (
              <Link
                className="inline-flex min-h-11 items-center font-bold text-primary"
                transitionTypes={GO}
                href={to("/plan/tasks")}
              >
                {c.close}
                <ChevronRight size={16} />
              </Link>
            )}
          </aside>
          <section id="comparison" className="min-w-0 space-y-3">
            {!groups.length && !activity.savings && !activity.reserve && (
              <p>{r.noData}</p>
            )}
            <h2 className="font-bold">{c.comparison}</h2>
            <div className="comparison-head">
              <span>{t.transactionForm.category}</span>
              <span>{r.budget}</span>
              <span>{r.actual}</span>
              <span>{workspaceText[locale].difference}</span>
            </div>
            {(["income", ...expenseGroups, "savings"] as const).map((k) => {
              const target = k === "other" ? 0 : plan[k],
                value = actual[k],
                delta = value - target;
              if (k === "other" && !value) return null;
              // Red is for spending over the limit. A goal not met yet is not an error.
              const goal = k === "income" || k === "savings";
              const negative = !goal && delta > 0;
              const parts = groups.filter((g) => g.group === k);
              return (
                <div
                  key={k}
                  id={k === "other" ? "outside" : undefined}
                  className="comparison-row space-y-1 border-t pt-3"
                >
                  {k === "other" && <ScrollToHash id="outside" />}
                  <div className="flex flex-wrap justify-between gap-1 font-semibold">
                    <h3>
                      {k === "other"
                        ? r.other
                        : k === "savings"
                          ? r.savings
                          : t.pay[k]}
                    </h3>
                    <span
                      className={
                        k === "other" || (goal && delta < 0)
                          ? "text-muted-foreground"
                          : negative
                            ? "text-destructive"
                            : "text-primary"
                      }
                    >
                      {k === "other"
                        ? workspaceText[locale].unallocated
                        : delta === 0
                          ? null
                          : delta < 0
                            ? (k === "income"
                                ? n.income
                                : k === "savings"
                                  ? n.missing
                                  : n.under) +
                              " · " +
                              money(-delta)
                            : delta > 0 && k !== "income" && k !== "savings"
                              ? n.over + " · " + money(delta)
                              : signed(delta)}
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
                    <span>
                      <span>{r.actual} · </span>
                      {money(value)}
                    </span>
                    <span>
                      <span>{r.budget} · </span>
                      {k === "other" ? "—" : money(target)}
                    </span>
                  </div>
                  {k === "income" && !value && (
                    <p className="comparison-note">{n.noIncome}</p>
                  )}
                  {parts.length > 0 && (
                    <details className="text-xs" open={k === "other"}>
                      <summary className="cursor-pointer py-2 text-primary">
                        {r.detail}
                      </summary>
                      {parts.map((g, i) => (
                        <div
                          className="flex flex-wrap justify-between gap-1 py-1"
                          key={i}
                        >
                          <span className="break-all">
                            {g.name ?? r.missing} ({g.entries})
                          </span>
                          <span>{money(g.cents)}</span>
                        </div>
                      ))}
                      {k === "other" && (
                        <Link
                          className="inline-flex min-h-11 items-center text-sm font-bold text-primary"
                          transitionTypes={GO}
                          href={to("/categories")}
                        >
                          {spending[locale].outside}
                          <ChevronRight size={16} />
                        </Link>
                      )}
                    </details>
                  )}
                </div>
              );
            })}
            <div className="tracking-total border-t py-3">
              <span>{c.total}</span>
              <b>
                <span className="min-[701px]:hidden">{r.budget} · </span>
                {money(budget)}
              </b>
              <strong className={spent > budget ? "text-destructive" : ""}>
                <span className="min-[701px]:hidden">{r.actual} · </span>
                {money(spent)}
              </strong>
            </div>
            <p className="text-xs text-muted-foreground">{r.rule}</p>
          </section>
        </div>
        <section className={section}>
          <h2 className="font-bold">{r.net}</h2>
          {(
            [
              [r.reserve, activity.reserve],
              [r.plannedCash, plannedCash],
              [r.cash, cash],
              [r.delta, cash - plannedCash],
            ] as const
          ).map(([title, value]) => (
            <div className="flex flex-wrap justify-between gap-1" key={title}>
              <span>{title}</span>
              <b>{money(value)}</b>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">{r.explanation}</p>
        </section>
        {past.some((a) => !a) && (
          <p role="alert">
            {n.partial}{" "}
            <a className="font-bold text-primary" href={link(offset)}>
              {n.retry}
            </a>
          </p>
        )}
        {trend.length > 0 && (
          <section className={section}>
            <h2 className="font-bold">{r.trend}</h2>
            <p className="text-xs text-muted-foreground">
              {r.spent} / {r.budget}
            </p>
            {trend.map((item) => (
              <Link
                key={item.index}
                className="block space-y-2 py-1"
                transitionTypes={BACK}
                href={link(item.index)}
              >
                <div className="flex items-center justify-between gap-1 font-semibold">
                  <span>
                    {date(item.range.from)} – {date(item.range.end)}
                  </span>
                  <ChevronRight size={16} />
                </div>
                <div className="relative h-2 rounded-full bg-track">
                  <div className="h-full overflow-hidden rounded-full">
                    <div
                      className={
                        "bar-fill h-full rounded-full " +
                        (item.spent > item.budget
                          ? "bg-destructive"
                          : "bg-primary")
                      }
                      style={{
                        ["--p" as string]: (100 * item.spent) / maxSpent,
                      }}
                    />
                  </div>
                  <span
                    className="absolute -top-1 h-4 w-0.5 bg-foreground"
                    style={{ left: (100 * item.budget) / maxSpent + "%" }}
                  />
                </div>
                <div className="text-xs">
                  {money(item.spent)} / {money(item.budget)}
                  {item.range.reference ? " · " + r.estimate : ""}
                </div>
              </Link>
            ))}
          </section>
        )}
        {activity.foreignCount > 0 && (
          <p>
            {r.excluded} · {activity.foreignCount}
          </p>
        )}
        <p className="text-xs text-muted-foreground">{r.updated}</p>
      </PageMotion>
    </div>
  );
}
