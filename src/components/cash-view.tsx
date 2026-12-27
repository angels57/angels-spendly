"use client";
import { useWide } from "./quick-dock";
import { responsive } from "@/i18n/responsive";
import { cashLabels } from "@/i18n/cash";
import Link from "next/link";
import { useState } from "react";
import {
  Eye,
  EyeOff,
  Wallet,
  CalendarDays,
  CreditCard,
  PiggyBank,
} from "lucide-react";
import { useLocale, useLocalHref } from "@/i18n/provider";
import { formatMoney } from "@/lib/money";
import { fromISODate, dateLocale } from "@/lib/dates";

type Summary = { income: number; expenses: number; from: string };
type Props = {
  budget: number;
  anchor?: { date: string; opening: number };
  currency: string;
  today: string;
  totals: { incomeCents: number; spentCents: number; balanceCents: number };
  month: Summary;
  pay: Summary | null;
  payday?: string;
  dues: { day: string; label: string; cents: number }[];
  savings: number;
};
export function CashView({
  budget,
  anchor,
  currency,
  today,
  totals,
  month,
  pay,
  payday,
  dues,
  savings,
}: Props) {
  const wide = useWide();
  const locale = useLocale(),
    labels = cashLabels[locale],
    to = useLocalHref();
  const [hidden, setHidden] = useState(false);
  const r = responsive[locale];
  const percent =
    pay && budget ? Math.round((100 * pay.expenses) / budget) : null;
  const money = (n: number) => formatMoney(n, currency, locale);
  const balanceMoney = (n: number) => (!wide && hidden ? "••••••" : money(n));
  const date = (s: string, year = false) =>
    fromISODate(s).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
      ...(year ? { year: "numeric" } : {}),
    });
  const reserved = dues.reduce((n, d) => n + d.cents, savings);
  const muted = "text-xs font-semibold text-muted-foreground";
  const line = "flex items-center gap-2 text-sm min-h-11";
  const header =
    "flex items-center justify-between gap-1 mb-2 font-extrabold text-lg";
  function card(name: string, data: Summary | null) {
    if (!data)
      return (
        <Link
          className="flex items-center justify-center rounded-2xl bg-muted p-3 text-center text-sm font-bold text-primary"
          href={to("/plan/edit")}
        >
          {labels.setup}
        </Link>
      );
    const net = data.income - data.expenses;
    return (
      <details className="min-w-0 rounded-2xl bg-[#f5f4fb] p-3 dark:bg-muted">
        <summary className="cursor-pointer list-none">
          <span className="flex items-center gap-1.5 text-sm font-bold">
            <CalendarDays className="size-4 text-primary" />
            {name}
          </span>
          <strong
            className={
              "mt-2 block text-[clamp(1rem,5vw,1.35rem)] tracking-tight [overflow-wrap:anywhere] " +
              (net < 0
                ? "text-rose-700 dark:text-rose-300"
                : net > 0
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "")
            }
          >
            {money(net)}
          </strong>
          <span className={muted}>
            {date(data.from)} – {date(today)}
          </span>
          <span
            aria-hidden
            className="mt-3 flex h-1.5 gap-0.5 rounded-full bg-border"
          >
            <span
              className="rounded-full bg-[#7356df]"
              style={{ flex: data.income }}
            />
            <span
              className="rounded-full bg-[#db9894]"
              style={{ flex: data.expenses }}
            />
          </span>
        </summary>
        <div className="mt-3 text-xs [overflow-wrap:anywhere]">
          {labels.income}
          <b className="block">{money(data.income)}</b>
          {labels.expenses}
          <b className="block">{money(data.expenses)}</b>
        </div>
      </details>
    );
  }
  const difference =
    pay && anchor && anchor.date >= pay.from
      ? Math.abs(pay.income - pay.expenses - totals.balanceCents)
      : 0;
  const balances = (
    <section className="home-balances">
      <h2 className={header}>
        {labels.balances}
        <span className={muted}>{date(today, true)}</span>
      </h2>
      <div className="grid grid-cols-2 items-start gap-2.5">
        {card(labels.monthly, month)}
        {card(labels.period, pay)}
      </div>
      <div className={"mt-2 flex items-center gap-1.5 " + muted}>
        <i className="size-2 rounded-full bg-[#7356df]" />
        {labels.income}
        <i className="ml-2 size-2 rounded-full bg-[#db9894]" />
        {labels.expenses}
      </div>
      {difference > 0 && (wide || !hidden) && (
        <details className="mt-3 border-t pt-2 text-sm">
          <summary className="cursor-pointer py-2 font-semibold">
            {labels.difference} · {money(difference)}
          </summary>
          <p className={muted}>{labels.explanation}</p>
        </details>
      )}
    </section>
  );
  const baseNote = (
    <p className="text-[13px]">
      {anchor ? (
        <>
          {labels.opening} {date(anchor.date, true)} · {money(anchor.opening)}
        </>
      ) : (
        <>
          {labels.historyTotal} · {currency}
        </>
      )}
    </p>
  );
  return (
    <div className="home-summary">
      <section className="home-hero relative overflow-hidden rounded-3xl bg-linear-to-br from-[#533dd1] to-[#6248d9] px-5 pt-5 pb-3 text-white">
        <svg
          aria-hidden
          className="pointer-events-none absolute top-0 right-0"
          width="140"
          height="135"
        >
          {Array.from({ length: 24 }, (_, i) => (
            <path
              key={i}
              d={`M ${i * 4} -10 Q 84 ${95 - i * 4} 156 ${62 + i * 3}`}
              fill="none"
              stroke="#fff"
              strokeOpacity=".19"
            />
          ))}
        </svg>
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <Wallet size={18} />
          {labels.actual}
          {!wide && (
            <button
              type="button"
              aria-label={hidden ? r.show : r.hide}
              className="absolute top-1 right-2 grid size-11 place-items-center"
              onClick={() => setHidden(!hidden)}
            >
              {hidden ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          )}
        </h2>
        <strong
          className="my-1 block text-[clamp(1.6rem,8vw,2.25rem)] leading-tight tracking-tight [overflow-wrap:anywhere]"
          aria-live="polite"
        >
          {balanceMoney(totals.balanceCents)}
        </strong>
        {(wide || (!pay && !hidden)) && baseNote}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/25 py-3 text-sm">
          <div>
            {labels.income}
            <b className="block [overflow-wrap:anywhere]">
              {balanceMoney(totals.incomeCents)}
            </b>
          </div>
          <div className="border-l border-white/25 pl-3">
            {labels.expenses}
            <b className="block [overflow-wrap:anywhere]">
              {balanceMoney(totals.spentCents)}
            </b>
          </div>
        </div>
      </section>
      {wide || !pay || !payday ? (
        balances
      ) : (
        <>
          <section className="mobile-period">
            <h2 className={header}>
              {r.period}
              <span className={muted}>
                {date(pay.from)} – {date(payday)}
              </span>
            </h2>
            <details>
              <summary className="cursor-pointer list-none text-sm font-semibold">
                <span className="flex justify-between">
                  {r.used}
                  <b
                    className={
                      percent !== null && percent > 100
                        ? "text-destructive"
                        : "text-primary"
                    }
                  >
                    {percent === null ? "—" : percent + " %"}
                  </b>
                </span>
                <span className="mt-2 block h-2 overflow-hidden rounded-full bg-primary/10">
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: Math.min(100, percent ?? 0) + "%" }}
                  />
                </span>
              </summary>
              <div className="space-y-2 pt-3 text-sm">
                <p>
                  {r.spent} · {money(pay.expenses)}
                </p>
                <p>
                  {r.planned} · {money(budget)}
                </p>
                <Link
                  href={to("/plan/budget")}
                  className="font-bold text-primary"
                >
                  {r.plan} ›
                </Link>
              </div>
            </details>
          </section>
          <details className="home-dues mobile-pay">
            <summary>
              <CalendarDays size={17} className="text-primary" />
              {r.payments}
              <b className="ml-auto">{money(reserved - savings)}</b>
            </summary>
            {dues.length ? (
              dues.map((d, i) => (
                <Link key={i} className={line} href={to("/recurring")}>
                  <span>
                    {d.label} · {date(d.day)}
                  </span>
                  <b className="ml-auto">{money(d.cents)}</b>
                </Link>
              ))
            ) : (
              <p className={line}>{r.none}</p>
            )}
          </details>
          <details className="home-dues mobile-save">
            <summary>
              <PiggyBank size={17} className="text-primary" />
              {r.save}
              <b className="ml-auto">{money(savings)}</b>
            </summary>
            <Link href={to("/plan/savings")} className={line}>
              {labels.savings} · {r.goals} ›
            </Link>
          </details>
          <details className="balance-more">
            <summary className="py-3 text-sm font-bold text-primary">
              {r.detail}
            </summary>
            {!hidden && (
              <>
                {baseNote}
                {balances}
              </>
            )}
          </details>
        </>
      )}
      {wide && payday && (
        <details className="home-dues" open={wide}>
          <summary className="cursor-pointer py-2 text-sm font-bold text-primary">
            {labels.until}
            <span className="ml-auto text-xs text-muted-foreground">
              {date(payday)}
            </span>
          </summary>
          <div className="divide-y rounded-2xl border px-3">
            {dues.map((d, i) => (
              <Link href={to("/recurring")} key={i} className={line}>
                <CreditCard size={17} className="shrink-0 text-primary" />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {d.label} · {date(d.day)}
                </span>
                <b className="ml-auto shrink-0">{money(d.cents)}</b>
              </Link>
            ))}
            <Link href={to("/plan/savings")} className={line}>
              <PiggyBank size={17} className="text-primary" />
              {labels.savings}
              <b className="ml-auto">{money(savings)}</b>
            </Link>
            <div
              className={line + " justify-between font-extrabold text-primary"}
            >
              {labels.total}
              <span>{money(reserved)}</span>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}
