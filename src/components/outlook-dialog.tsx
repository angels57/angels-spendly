"use client";
import { useState } from "react";
import { ChartNoAxesCombined, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Dialog, DialogTrigger, DialogContent, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { copy } from "@/i18n/outlook";
import { useLocale, useLocalHref } from "@/i18n/provider";
import { simulate, type Outlook } from "@/lib/outlook";
import { formatMoney } from "@/lib/money";
import { dateLocale, fromISODate } from "@/lib/dates";

export function OutlookDialog({
  insights,
  currency,
  balance,
  savings,
  today,
}: {
  insights: Outlook | null;
  currency: string;
  balance: number;
  savings: number;
  today: string;
}) {
  const locale = useLocale(),
    t = copy[locale],
    to = useLocalHref();
  const [question, setQuestion] = useState("");
  const amount = simulate(question, currency, locale);
  const money = (n: number) => formatMoney(n, currency, locale);
  const date = (s: string) =>
    fromISODate(s).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
    });
  const row = (label: string, n: number) => (
    <div className="flex flex-wrap justify-between gap-x-2 py-1">
      <span>{label}</span>
      <b className={n < 0 ? "text-destructive" : ""}>{money(n)}</b>
    </div>
  );
  const p = insights?.projection,
    week = insights?.week,
    previous = insights?.previous,
    idea = insights?.opportunity;
  const delta = week && previous ? week.expense - previous.expense : 0;
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) setQuestion("");
      }}
    >
      <DialogTrigger className="mt-1 flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold text-primary">
        <ChartNoAxesCombined size={17} />
        {t.open}
        <ChevronRight size={15} />
      </DialogTrigger>
      <DialogContent className="max-h-[88dvh] overflow-y-auto rounded-3xl p-5 wrap-anywhere sm:max-w-2xl sm:p-7">
        <DialogTitle className="pr-6 text-xl font-extrabold">
          {t.title}
        </DialogTitle>
        {!insights ? (
          <p role="alert">{t.error}</p>
        ) : (
          <>
            {p ? (
              <section className="rounded-2xl bg-gradient-to-br from-[#523cc5] to-[#6549d7] p-4 text-white sm:p-5">
                <h3>
                  {t.before} {date(p.payday)}
                </h3>
                <strong className="text-3xl font-extrabold">
                  {money(p.close)}
                </strong>
                <div className="mt-3 border-t border-white/30 pt-2">
                  {row(t.due, p.due)}
                  {row(t.trend, p.trend)}
                  <div className="flex flex-wrap justify-between gap-1">
                    {t.margin}
                    <b>{money(p.margin)}</b>
                  </div>
                </div>
                {(p.margin < 0 || p.close < 0) && (
                  <p className="mt-2 font-bold text-[#ffe0d2]">
                    {p.margin < 0 ? t.alert : t.negative}
                  </p>
                )}
                <p className="mt-2 text-xs text-white/90">
                  {p.limited ? t.limited : t.basis}
                </p>
              </section>
            ) : (
              <Link
                className="font-bold text-primary"
                href={to("/plan/budget")}
              >
                {t.setup}
              </Link>
            )}
            <div className="grid min-w-0 gap-5 sm:grid-cols-2">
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
                  {amount ? (
                    <>
                      {row(t.now, balance - amount)}
                      {p && (
                        <>
                          {row(t.after, p.close - amount)}
                          {row(t.margin, p.margin - amount)}
                          {savings > 0 &&
                            row(t.goal, p.close - amount - savings)}
                          <p className="mt-1 font-bold">
                            {Math.min(p.close - savings, p.margin, balance) <
                            amount
                              ? t.risk
                              : t.ok}
                          </p>
                        </>
                      )}
                    </>
                  ) : (
                    question && <p>{t.invalid}</p>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{t.note}</p>
                {p && (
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
              {week && previous && (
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
