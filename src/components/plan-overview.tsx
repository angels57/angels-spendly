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
import { ChevronRight, Pencil, CalendarDays } from "lucide-react";
import { getDictionary, getLocale, getLocalHref } from "@/i18n/server";
import { formatMoney } from "@/lib/money";
import { dateLocale, fromISODate } from "@/lib/dates";
import { available, type Plan, type payPeriod } from "@/lib/pay-plan";

type Period = ReturnType<typeof payPeriod>;
type Props = {
  plan: Plan;
  period: Period;
  today: string;
  result: ReturnType<typeof available>;
  reason: string | null;
  spent: number;
  budget: number;
};

export async function PlanOverview({
  plan,
  period,
  today,
  result,
  reason,
  spent,
  budget,
}: Props) {
  const [{ planView: v, pay: t, planDesign: d, report }, locale, to] =
    await Promise.all([getDictionary(), getLocale(), getLocalHref()]);
  const outside = report.other;
  const money = (n: number) => formatMoney(n, plan.currency, locale);
  const date = (s: string) =>
    fromISODate(s).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
    });
  const n = planNav[locale];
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
            name: k === "other" ? outside : t[k],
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
            <div key={x.key} data-group={x.key} className="border-b py-3">
              <div className="plan-between">
                <b>{x.name}</b>
                <b>{x.limit ? Math.round(100 * x.ratio) + "%" : n.na}</b>
              </div>
              <small>
                {money(x.amount)}
                {x.key !== "other" && " / " + money(x.limit)}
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
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-track">
                  <div
                    className="bar-fill h-full rounded-full"
                    style={{
                      ["--p" as string]: Math.min(100, x.ratio * 100),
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
                risk.key === "other"
                  ? workspaceText[locale].unallocated
                  : risk.name +
                    " · " +
                    (risk.amount > risk.limit ? d.over : copy.near)
              }
              detail={
                risk.key === "other"
                  ? money(risk.amount)
                  : money(Math.abs(risk.limit - risk.amount)) +
                    " · " +
                    (risk.amount > risk.limit ? d.over : copy.limit)
              }
              action={copy.review}
              target={to(
                "/plan/report" + (risk.key === "other" ? "#outside" : ""),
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
    </section>
  );
}
