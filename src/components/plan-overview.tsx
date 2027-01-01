import { nearLimit } from "@/lib/home-assistant";
import { workspaceText } from "@/i18n/workspace";
import { Overview, Suggestion } from "@/components/tracking";
import { tracking } from "@/i18n/tracking";
import { createClient } from "@/lib/supabase/server";
import {
  activitySchema,
  shift,
  summarize,
  expenseGroups,
} from "@/lib/period-report";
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
  const copy = tracking[locale];
  const db = await createClient();
  const { data } = await db.rpc("period_activity", {
    p_list: plan.list_id,
    p_currency: plan.currency,
    p_from: period.from,
    p_to: shift(today, 1),
  });
  const activity = activitySchema.safeParse(data).data;
  const totals = activity ? summarize(plan, activity) : null;
  const lines = totals
    ? expenseGroups
        .map((k) => {
          const limit = k === "other" ? 0 : plan[k],
            amount = totals.actual[k];
          return {
            key: k,
            name: k === "other" ? (locale === "es" ? "Otros" : "Other") : t[k],
            amount,
            limit,
            ratio: limit ? amount / limit : amount ? Infinity : 0,
          };
        })
        .filter((x) => x.limit || x.amount)
    : [];
  const risk = lines
    .filter(
      (x) =>
        nearLimit(x.amount, x.limit) &&
        !(x.amount === x.limit && x.key === "obligations"),
    )
    .sort((a, b) => b.ratio - a.ratio)[0];
  const gap = budget - spent;
  return (
    <section className="v4 tracking min-w-0 wrap-anywhere">
      <Overview
        expense
        label={
          <>
            <CalendarDays size={18} />
            {n.spent}
          </>
        }
        value={money(spent)}
        note={
          <>
            {budget ? d.used(Math.round((100 * spent) / budget)) : n.na} ·{" "}
            {n.of} {money(budget)} · {n.close} {date(period.end)}
          </>
        }
        metric={gap < 0 ? d.over : copy.limit}
        amount={money(Math.abs(gap))}
      />
      <div className="v4-grid">
        <div>
          <div className="plan-between">
            <h2>{copy.categories}</h2>
            <Link
              className="flex min-h-11 items-center gap-1 font-bold text-primary"
              href={to("/plan/edit")}
              aria-label={t.edit}
            >
              <Pencil size={16} />
              {n.edit}
            </Link>
          </div>
          {!totals && <p>{v.unavailable}</p>}
          {lines.map((x) => (
            <div key={x.key} className="border-b py-3">
              <div className="plan-between">
                <b>{x.name}</b>
                <b>{x.limit ? Math.round(100 * x.ratio) + "%" : n.na}</b>
              </div>
              <small>
                {money(x.amount)} /{" "}
                {x.key === "other"
                  ? workspaceText[locale].unallocated
                  : money(x.limit)}
              </small>
              {x.key === "wants" && (
                <p className="mt-1 text-sm">
                  {result.remaining < 0 ? d.over : t.left} ·{" "}
                  <b className={result.remaining < 0 ? "text-destructive" : ""}>
                    {money(Math.abs(result.remaining))}
                  </b>
                  {reason && (
                    <span className="block text-muted-foreground">
                      {reason}
                    </span>
                  )}
                </p>
              )}
              {x.limit > 0 && (
                <div className="mt-2 h-1.5 rounded-full bg-track">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: Math.min(100, x.ratio * 100) + "%",
                      background:
                        x.ratio > 1
                          ? "var(--destructive)"
                          : x.key === "obligations" && x.ratio === 1
                            ? "#37bf99"
                            : nearLimit(x.amount, x.limit)
                              ? "#edab58"
                              : "var(--primary)",
                    }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
        <aside className="v4-side">
          {risk && (
            <Suggestion
              locale={locale}
              title={
                risk?.key === "other"
                  ? workspaceText[locale].unallocated
                  : risk
                    ? risk.name +
                      " · " +
                      (risk.amount > risk.limit ? d.over : copy.near)
                    : copy.on
              }
              detail={
                risk?.key === "other"
                  ? money(risk.amount)
                  : risk
                    ? money(Math.abs(risk.limit - risk.amount)) +
                      " · " +
                      (risk.amount > risk.limit ? d.over : copy.limit)
                    : n.close +
                      " · " +
                      date(period.end) +
                      " · " +
                      t.next +
                      " " +
                      date(period.to)
              }
              action={copy.review}
              target={to(
                risk?.key === "other" ? "/transactions" : "/plan/report",
              )}
            />
          )}
          <details className="tracking-split">
            <summary>{v.split}</summary>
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
                      <ChevronRight
                        className="text-muted-foreground"
                        size={16}
                      />
                    ) : (
                      <span className="w-4" />
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        </aside>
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
          <summary>{n.pace}</summary>{" "}
          <p className="mt-2 text-sm font-semibold">
            {result.remaining < 0 ? d.over : v.until + " " + date(period.end)}
          </p>
          <strong className="block text-lg leading-tight font-extrabold tracking-tight">
            {result.remaining < 0 ? "+" : ""}
            {money(Math.abs(result.remaining))}
          </strong>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-track">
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
          <Suspense fallback={null}>
            <Comparison plan={plan} period={period} today={today} />
          </Suspense>
        </details>
      </div>
    </section>
  );
}
