"use client";
import { useWide } from "./quick-dock";
import { responsive } from "@/i18n/responsive";
import { Dialog, DialogContent, DialogTrigger, DialogTitle } from "./ui/dialog";
import { cashLabels, spendingMessage } from "@/i18n/cash";
import Link from "next/link";
import { useState } from "react";
import {
  ReceiptText,
  Shapes,
  ChevronDown,
  ChevronRight,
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
  history: React.ReactNode;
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
  history,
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
  const amount = (n: number) => (hidden ? "••••••" : money(n));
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
  const primary = pay ?? month;
  const range = (start: string) =>
    (start.slice(0, 7) === today.slice(0, 7) && locale === "es"
      ? Number(start.slice(-2))
      : date(start)) +
    " – " +
    date(today);
  const difference =
    pay && anchor && anchor.date >= pay.from
      ? Math.abs(pay.income - pay.expenses - totals.balanceCents)
      : 0;
  const figures = (data: Summary) => {
    const result = data.income - data.expenses;
    return (
      <div className="spend-figures">
        <span>
          {labels.income}
          <b>{amount(data.income)}</b>
        </span>
        <span>
          {data === pay ? labels.period : labels.monthly}
          <b
            className={
              hidden
                ? ""
                : result < 0
                  ? "outflow"
                  : result > 0
                    ? "positive"
                    : ""
            }
          >
            {!hidden && result > 0 ? "+" : ""}
            {amount(result)}
          </b>
        </span>
      </div>
    );
  };
  return (
    <div className="home-summary">
      <section className="spend-card">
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
        <header>
          <h2>
            <ReceiptText size={18} />
            {pay ? labels.payExpenses : labels.monthExpenses}
          </h2>
          <span>{range(primary.from)}</span>
          <button
            type="button"
            aria-label={
              locale === "es"
                ? hidden
                  ? "Mostrar cifras de esta tarjeta"
                  : "Ocultar cifras de esta tarjeta"
                : hidden
                  ? "Show figures on this card"
                  : "Hide figures on this card"
            }
            onClick={() => setHidden(!hidden)}
          >
            {hidden ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </header>
        <div className="spend-main">
          <strong className="outflow" aria-live="polite">
            {amount(primary.expenses)}
          </strong>
          {!hidden && (
            <p className="spend-caption">
              {spendingMessage(primary.expenses, primary.income, locale, !!pay)}
            </p>
          )}
          {figures(primary)}
        </div>
        {pay ? (
          <details>
            <summary>
              <span>
                <CalendarDays size={18} />
                {labels.monthExpenses}
              </span>
              <small>{range(month.from)}</small>
              <b className="outflow">{amount(month.expenses)}</b>
              <ChevronDown size={17} />
            </summary>
            {figures(month)}
          </details>
        ) : (
          <Link className="spend-link" href={to("/plan/edit")}>
            {labels.setup}
            <ChevronRight size={17} />
          </Link>
        )}
        <details className="spend-balance">
          <summary>
            <span>
              <Wallet size={18} />
              {labels.actual}
            </span>
            <small>{date(today, true)}</small>
            <b className={totals.balanceCents < 0 && !hidden ? "outflow" : ""}>
              {amount(totals.balanceCents)}
            </b>
            <ChevronDown size={17} />
          </summary>
          <p>
            {anchor ? (
              <>
                {labels.opening} {date(anchor.date, true)} ·{" "}
                {amount(anchor.opening)}
              </>
            ) : (
              labels.historyTotal
            )}{" "}
            · {currency}
          </p>
          <div className="spend-figures">
            <span>
              {labels.income}
              <b>{amount(totals.incomeCents)}</b>
            </span>
            <span>
              {labels.expenses}
              <b className="outflow">{amount(totals.spentCents)}</b>
            </span>
          </div>
          {difference > 0 && !hidden && (
            <details className="spend-gap">
              <summary>
                {labels.difference} · {amount(difference)}
                <ChevronDown size={16} />
              </summary>
              <p>{labels.explanation}</p>
            </details>
          )}
        </details>
        <Dialog>
          <DialogTrigger className="spend-link" disabled={hidden}>
            <Shapes size={17} />
            {labels.history}
            <ChevronRight size={17} />
          </DialogTrigger>
          <DialogContent className="max-h-[88dvh] overflow-y-auto overscroll-contain sm:max-w-lg">
            <DialogTitle className="pr-8">{labels.history}</DialogTitle>
            {history}
          </DialogContent>
        </Dialog>
      </section>
      {!wide && pay && payday && (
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
