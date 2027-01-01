"use client";
import { Runway } from "./runway";
import { runwayCopy } from "@/i18n/runway";
import type { Upcoming } from "@/lib/outlook";
import { useState } from "react";
import { ChartNoAxesCombined, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Dialog, DialogTrigger, DialogContent, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { copy } from "@/i18n/outlook";
import { useLocale, useLocalHref } from "@/i18n/provider";
import { shift } from "@/lib/period-report";
import {
  closingMargin,
  projectionStatus,
  dailyPlan,
  simulate,
  type Outlook,
} from "@/lib/outlook";
import { formatMoney } from "@/lib/money";
import { dateLocale, fromISODate } from "@/lib/dates";

export function OutlookDialog({
  dues,
  insights,
  currency,
  balance,
  savings,
  wantsLeft,
  today,
}: {
  dues: Upcoming[];
  insights: Outlook | null;
  currency: string;
  balance: number;
  savings: number;
  wantsLeft: number | null;
  today: string;
}) {
  const locale = useLocale(),
    t = copy[locale],
    to = useLocalHref();
  const [timeline, setTimeline] = useState(false);
  const [question, setQuestion] = useState("");
  const amount = simulate(question, currency);
  const money = (n: number) => formatMoney(n, currency, locale);
  const date = (s: string) =>
    fromISODate(s).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
    });
  const row = (label: string, n: number) => (
    <div className="flex flex-wrap justify-between gap-x-2 py-1">
      <span>{label}</span>
      <b
        className={
          n < 0
            ? "text-[#ffe0d2] in-[section:not(.bg-hero)]:text-destructive"
            : ""
        }
      >
        {money(n)}
      </b>
    </div>
  );
  const p = insights?.projection,
    week = insights?.week,
    previous = insights?.previous,
    idea = insights?.opportunity;
  const base = p && dailyPlan(p, savings, 0, currency);
  const scenario = p && dailyPlan(p, savings, amount ?? 0, currency);
  const margin = p ? closingMargin(p.close, savings, amount ?? 0) : 0;
  // Discretionary money only matters once there is a purchase to judge.
  const wantsAfter =
    amount && wantsLeft !== null ? wantsLeft - amount : undefined;
  const status = projectionStatus(
    margin,
    (p?.margin ?? 0) - (amount ?? 0),
    wantsAfter,
  );
  const verdict =
    status === "shortfall"
      ? amount
        ? t.risk
        : t.shortfall
      : status === "overWants"
        ? t.overWants(money(-(wantsAfter ?? 0)))
        : status === "overBudget"
          ? t.alert
          : amount
            ? wantsAfter === undefined
              ? t.ok
              : t.okWants(money(wantsAfter))
            : null;
  const delta = week && previous ? week.expense - previous.expense : 0;
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          setQuestion("");
          setTimeline(false);
        }
      }}
    >
      <DialogTrigger className="spend-simulate">
        <ChartNoAxesCombined size={17} />
        {t.open}
        <ChevronRight size={15} />
      </DialogTrigger>
      <DialogContent className="max-h-[88dvh] overflow-y-auto rounded-3xl p-5 wrap-anywhere sm:max-w-2xl sm:p-7">
        <DialogTitle className="pr-6 text-xl font-extrabold">
          {t.title}
        </DialogTitle>
        {p && (
          <div className="flex rounded-xl bg-muted p-1">
            {([false, true] as const).map((value) => (
              <button
                type="button"
                key={String(value)}
                aria-pressed={timeline === value}
                onClick={() => setTimeline(value)}
                className="min-h-11 flex-1 cursor-pointer rounded-lg font-bold text-muted-foreground aria-pressed:bg-background aria-pressed:text-primary aria-pressed:shadow-sm"
              >
                {runwayCopy[locale][value ? "timeline" : "summary"]}
              </button>
            ))}
          </div>
        )}
        {p && timeline ? (
          <Runway
            {...{
              p,
              dues,
              question,
              setQuestion,
              balance,
              currency,
              today,
              savings,
              wantsLeft,
            }}
          />
        ) : !insights ? (
          <p role="alert">{t.error}</p>
        ) : (
          <>
            {p ? (
              <section className="rounded-2xl bg-hero p-4 text-white sm:p-5">
                <div role="status">
                  {verdict && (
                    <p className="mb-3 border-b border-white/30 pb-3 text-base font-extrabold">
                      {verdict}
                    </p>
                  )}
                  <h3>
                    {t.closing} · {date(shift(p.payday, -1))}
                    {amount ? " · " + t.withPurchase : ""}
                  </h3>
                  <strong className="text-3xl font-extrabold">
                    {money(margin)}
                  </strong>
                  <p className="mt-1 text-sm">
                    {t.reserved} {money(savings)}
                  </p>
                  {scenario && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-1 border-t border-white/30 pt-2">
                      <span>{amount ? t.newDaily : t.daily}</span>
                      <b className="text-lg">{money(scenario.daily)}</b>
                    </div>
                  )}

                  {p.limited && <p className="text-sm">{t.limited}</p>}
                </div>
                <details>
                  <summary className="min-h-11 cursor-pointer py-3 font-bold text-white/90">
                    {t.explain}
                  </summary>
                  <div className="border-t border-white/30 pt-2">
                    <p>
                      {t.days} · {p.days}
                    </p>
                    {row(t.now, balance - (amount ?? 0))}
                    {amount
                      ? row(t.after, p.close - amount)
                      : row(t.before + " " + date(p.payday), p.close)}
                    {row(t.reserve, savings)}
                    {row(t.due, p.due)}
                    {row(t.trend, p.trend)}
                    <div className="flex flex-wrap justify-between gap-1">
                      {t.margin}
                      <b>{money(p.margin - (amount ?? 0))}</b>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-white/90">
                    {!p.limited && t.basis} {t.basisDaily}
                  </p>
                </details>
              </section>
            ) : (
              <Link
                className="font-bold text-primary"
                href={to("/plan/budget")}
              >
                {t.setup}
              </Link>
            )}
            <div
              className={
                "grid min-w-0 gap-4 " + (!amount || !p ? "sm:grid-cols-2" : "")
              }
            >
              <section className="min-w-0">
                <label className="grid gap-2 font-bold">
                  {t.ask}
                  <Input
                    className="h-11 text-base font-normal"
                    value={question}
                    placeholder={t.hint}
                    maxLength={80}
                    aria-invalid={!!question && !amount}
                    onChange={(e) => setQuestion(e.target.value)}
                  />
                </label>
                <div aria-live="polite" className="mt-2 text-sm">
                  {!amount && question && <p>{t.invalid}</p>}
                  {!amount && wantsLeft !== null && row(t.wants, wantsLeft)}
                  {amount && !p && row(t.now, balance - amount)}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{t.note}</p>
                {p &&
                  scenario &&
                  base &&
                  (!question || amount) &&
                  Boolean(amount || scenario.cut || scenario.gap) && (
                    <div className="mt-2">
                      {!amount && (
                        <h3 className="font-bold text-primary">{t.adjust}</h3>
                      )}
                      {amount && (
                        <details>
                          <summary className="min-h-11 cursor-pointer py-3 font-bold text-primary">
                            {t.compare}
                          </summary>
                          <p>{t.daily}</p>
                          {row(t.base, base.daily)}
                          {row(t.scenario, scenario.daily)}
                        </details>
                      )}
                      {scenario.gap ? (
                        <>
                          <p className="mt-1">
                            {p.margin < p.close - savings
                              ? t.budgetGap
                              : t.short}{" "}
                            <b className="text-destructive">
                              {money(scenario.gap)}
                            </b>
                            .
                          </p>
                          <Link
                            className="inline-flex min-h-11 items-center font-bold text-primary"
                            href={to("/plan/budget")}
                          >
                            {t.reviewPlan}
                            <ChevronRight size={16} />
                          </Link>
                        </>
                      ) : scenario.cut ? (
                        <p>
                          {t.reduce} <b>{money(scenario.cut)}</b>.
                        </p>
                      ) : null}
                    </div>
                  )}
                {p && !amount && (
                  <div className="mt-4 border-t pt-3">
                    <h3 className="font-bold">{t.save}</h3>
                    {idea ? (
                      <>
                        <p className="mt-1 font-semibold">
                          {idea.name} · {money(idea.amount)}
                        </p>
                        <p>
                          {t.idea} <b>{money(idea.cut)}</b>.
                        </p>
                      </>
                    ) : (
                      <p>{t.none}</p>
                    )}
                  </div>
                )}
              </section>
              {(!amount || !p) && week && previous && (
                <section className="min-w-0 border-t pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
                  <h3 className="font-bold">{t.week}</h3>
                  <small>
                    {date(insights.start)} – {date(today)}
                  </small>
                  {row(t.income, week.income)}
                  {row(t.expense, week.expense)}
                  {row(t.net, week.income - week.expense)}
                  <p className="mt-2">
                    {week.count && previous.count
                      ? delta
                        ? (delta > 0 ? t.up : t.down) +
                          " · " +
                          money(Math.abs(delta))
                        : t.same
                      : t.empty}
                  </p>
                  {insights.drivers.length > 0 && (
                    <div className="mt-4 border-t pt-3">
                      <h3 className="mb-1 font-bold">{t.drivers}</h3>
                      {insights.drivers.map((x, i) => (
                        <div
                          key={i}
                          className="flex flex-wrap items-center justify-between gap-1 py-1"
                        >
                          <span>{x.name ?? t.unknown}</span>
                          <b
                            className={
                              x.delta > 0 ? "text-destructive" : "text-income"
                            }
                          >
                            {x.delta > 0 ? "+" : ""}
                            {money(x.delta)}
                          </b>
                        </div>
                      ))}
                    </div>
                  )}
                  <Link
                    className="inline-flex min-h-11 items-center font-bold text-primary"
                    href={to("/transactions")}
                  >
                    {t.review}
                    <ChevronRight size={16} />
                  </Link>
                </section>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
