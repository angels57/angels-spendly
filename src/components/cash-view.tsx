"use client";
import { useWide } from "./quick-dock";
import { responsive } from "@/i18n/responsive";
import { cashLabels } from "@/i18n/cash";
import Link from "next/link";
import { Wallet, CalendarDays, CreditCard, PiggyBank } from "lucide-react";
import { useLocale, useLocalHref } from "@/i18n/provider";
import { formatMoney } from "@/lib/money";
import { fromISODate, dateLocale } from "@/lib/dates";

type Summary = { income: number; expenses: number; from: string };
type Props = {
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
  const money = (n: number) => formatMoney(n, currency, locale);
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
        </h2>
        <strong
          className="my-1 block text-[clamp(1.6rem,8vw,2.25rem)] leading-tight tracking-tight [overflow-wrap:anywhere]"
          aria-live="polite"
        >
          {money(totals.balanceCents)}
        </strong>
        <p className="text-[13px]">
          {anchor ? (
            <>
              {labels.opening} {date(anchor.date, true)} ·{" "}
              {money(anchor.opening)}
            </>
          ) : (
            <>
              {labels.historyTotal} · {currency}
            </>
          )}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/25 py-3 text-sm">
          <div>
            {labels.income}
            <b className="block [overflow-wrap:anywhere]">
              {money(totals.incomeCents)}
            </b>
          </div>
          <div className="border-l border-white/25 pl-3">
            {labels.expenses}
            <b className="block [overflow-wrap:anywhere]">
              {money(totals.spentCents)}
            </b>
          </div>
        </div>
      </section>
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
      </section>
      {payday && (
        <details className="home-dues" open={wide}>
          <summary className="cursor-pointer py-2 text-sm font-bold text-primary">
            {!wide && <CalendarDays size={17} className="text-primary" />}
            {wide ? labels.until : responsive[locale].upcoming}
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
            <Link href={to("/plan")} className={line}>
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
