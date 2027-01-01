"use client";
import { useLocalHome } from "./offline-context";
import { HeaderQueue } from "./offline-queue";

import { PersonalLoans } from "./personal-loans";
import { OutlookDialog } from "./outlook-dialog";
import { untilPayday, type Outlook } from "@/lib/outlook";
import { assistantText, adviceText } from "@/i18n/assistant";
import type { Advice } from "@/lib/home-assistant";
import { Dialog, DialogContent, DialogTrigger, DialogTitle } from "./ui/dialog";
import { cashLabels, spendingMessage } from "@/i18n/cash";
import Link from "next/link";
import { useHiddenAmounts } from "@/lib/hidden-amounts";
import {
  CalendarCheck,
  ReceiptText,
  Sparkles,
  ArrowRight,
  ChevronRight,
  Eye,
  EyeOff,
  Wallet,
} from "lucide-react";
import { useLocale, useLocalHref } from "@/i18n/provider";
import { formatMoney } from "@/lib/money";
import { fromISODate, dateLocale } from "@/lib/dates";

type Summary = { income: number; expenses: number; from: string };
type Bill = { day: string; label: string; cents: number };
type Props = {
  hideAmounts: boolean;
  /** Money already moved to pockets: part of the balance, not of what is left. */
  pocketed: number;
  planned: Bill[];
  personal: import("@/lib/personal").PersonalLoan[] | null;
  firstUse: boolean;
  insights: Outlook | null;
  history: React.ReactNode;
  advice: Advice;
  end?: string;
  anchor?: { date: string; opening: number };
  currency: string;
  today: string;
  totals: { incomeCents: number; spentCents: number; balanceCents: number };
  month: Summary;
  pay: Summary | null;
  payday?: string;
  dues: Bill[];
  savings: number;
  wantsLeft: number | null;
};
export function CashView({
  hideAmounts,
  pocketed,
  planned,
  firstUse,
  insights,
  personal: serverPersonal,
  history,
  advice,
  end: serverEnd,
  anchor,
  currency,
  today: serverToday,
  totals: serverTotals,
  month: serverMonth,
  pay: serverPay,
  payday: serverPayday,
  dues: serverDues,
  savings,
  wantsLeft,
}: Props) {
  const local = useLocalHome();
  const totals = local?.view ?? serverTotals;
  const personal = local?.view.loans ?? serverPersonal;
  const today = local?.today ?? serverToday;
  const dues = [
    ...(local?.view.dues ?? serverDues),
    ...planned.filter((d) => d.day > today),
  ].sort((a, b) => a.day.localeCompare(b.day));
  const spendable = totals.balanceCents - pocketed;
  const month = local?.view.month ?? serverMonth;
  const pay = local?.view.pay === undefined ? serverPay : local.view.pay;
  const end = local ? local.view.period?.end : serverEnd;
  const payday = local ? local.view.period?.to : serverPayday;
  const locale = useLocale(),
    labels = cashLabels[locale],
    to = useLocalHref();
  const [hidden, setHidden] = useHiddenAmounts(hideAmounts);
  const money = (n: number) => formatMoney(n, currency, locale);
  const amount = (n: number) => (hidden ? "••••••" : money(n));
  const date = (s: string, year = false) =>
    fromISODate(s).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
      ...(year ? { year: "numeric" } : {}),
    });
  const primary = pay ?? month;
  // Payday bills are paid with the next income, so they stay out of this one.
  const left =
    pay && payday ? untilPayday(spendable, dues, savings, payday) : null;
  const bills = left && payday ? dues.filter((d) => d.day < payday) : dues;
  const reserved = bills.reduce((n, d) => n + d.cents, savings + pocketed);
  const loansFlow =
    totals.balanceCents -
    (anchor?.opening ?? 0) -
    totals.incomeCents +
    totals.spentCents;
  const showAdvice = !(firstUse && !dues.length && advice.kind === "setup");
  const close = end ?? (local?.view.staleMonth ? local.view.asOf : today);
  const range =
    (primary.from.slice(0, 7) === close.slice(0, 7) && locale === "es"
      ? Number(primary.from.slice(-2))
      : date(primary.from)) +
    " – " +
    date(close);
  const t = assistantText[locale];
  const tip = adviceText(advice, locale, today, money, date);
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

        <button
          className="spend-eye"
          type="button"
          aria-label={hidden ? t.show : t.hide}
          onClick={() => setHidden(!hidden)}
        >
          {hidden ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
        <div className="spend-main">
          <header>
            <h2>
              {left ? <CalendarCheck size={18} /> : <ReceiptText size={18} />}
              {left
                ? left.left < 0
                  ? labels.short
                  : labels.left
                : pay
                  ? labels.payExpenses
                  : labels.monthExpenses}
            </h2>
            <small>
              {left && payday ? labels.payday(date(payday)) : range}
            </small>
          </header>
          <strong className={left && left.left < 0 ? "outflow" : ""}>
            {amount(left ? Math.abs(left.left) : primary.expenses)}
          </strong>
          {left && (
            <>
              <p className="spend-basis">
                {hidden
                  ? "••••••"
                  : labels.reserved(money(left.due), money(savings + pocketed))}
              </p>
              <p className="spend-total">
                <span>{labels.payExpenses}</span>{" "}
                <b>{amount(primary.expenses)}</b>
              </p>
            </>
          )}
          <p className="spend-caption">
            {hidden
              ? "••••••"
              : spendingMessage(
                  primary.expenses,
                  primary.income,
                  locale,
                  !!pay,
                )}
          </p>
          {!hidden && !local?.limited && showAdvice && (
            <OutlookDialog
              dues={dues}
              insights={insights}
              currency={currency}
              balance={spendable}
              savings={savings}
              wantsLeft={wantsLeft}
              today={today}
            />
          )}
        </div>
        <Dialog>
          <DialogTrigger disabled={hidden} className="balance-trigger">
            <span>
              <Wallet size={19} />
              <span>{labels.actual}</span> · {date(today)}
            </span>
            <b className={totals.balanceCents < 0 ? "outflow" : ""}>
              {amount(totals.balanceCents)}
            </b>
            <small>
              <span>{t.detail}</span>
              <ChevronRight size={17} />
            </small>
          </DialogTrigger>
          <DialogContent className="max-h-[88dvh] overflow-y-auto overscroll-contain sm:max-w-lg">
            <DialogTitle>{t.title}</DialogTitle>
            <div className="cash-detail">
              <h3>
                {labels.actual} · {date(today, true)}
              </h3>
              <b>{money(totals.balanceCents)}</b>
              <p>
                {anchor
                  ? labels.opening +
                    " " +
                    date(anchor.date, true) +
                    " · " +
                    money(anchor.opening)
                  : labels.historyTotal}
              </p>
              <p>
                {labels.income} {money(totals.incomeCents)} · {labels.expenses}{" "}
                {money(totals.spentCents)}
                {loansFlow !== 0 && (
                  <>
                    {" "}
                    · {labels.loans} {money(loansFlow)}
                  </>
                )}
              </p>
              {pay && (
                <>
                  <h3>
                    {labels.payExpenses} · {range}
                  </h3>
                  <p>
                    {labels.income} {money(pay.income)} · {labels.period}{" "}
                    {money(pay.income - pay.expenses)}
                  </p>
                  {payday && (
                    <p>
                      {t.next} · {date(payday)}
                    </p>
                  )}
                  {anchor && anchor.date >= pay.from && (
                    <p>{labels.explanation}</p>
                  )}
                </>
              )}
              <h3>
                {labels.monthExpenses} · {money(month.expenses)}
              </h3>
              <p>
                {labels.income} {money(month.income)} · {labels.monthly}{" "}
                {money(month.income - month.expenses)}
              </p>
              {reserved > 0 && (
                <>
                  <h3>
                    {labels.total} · {money(reserved)}
                  </h3>
                  {bills.map((d, i) => (
                    <p key={i}>
                      {date(d.day)} · {d.label} · {money(d.cents)}
                    </p>
                  ))}
                  {pocketed > 0 && (
                    <p>
                      {labels.pocketed} · {money(pocketed)}
                    </p>
                  )}
                  {savings > 0 && (
                    <p>
                      {labels.savings} · {money(savings)}
                    </p>
                  )}
                </>
              )}
              <h3>{labels.history}</h3>
            </div>
            {history}
          </DialogContent>
        </Dialog>
      </section>
      {!hidden && <HeaderQueue />}
      {!hidden && (
        <PersonalLoans
          loans={personal}
          currency={currency}
          today={today}
          balance={totals.balanceCents}
        />
      )}
      {!hidden && !local?.limited && showAdvice && (
        <article
          className="spend-advice"
          aria-label={t.name}
          data-advice={advice.kind}
        >
          <div>
            <span>
              <Sparkles size={19} />
              {t.name}
            </span>
            <h2>{tip.title}</h2>
            <p>{tip.body}</p>
          </div>
          <Link href={to(tip.path)}>
            {tip.cta}
            <ArrowRight size={17} />
          </Link>
        </article>
      )}
    </div>
  );
}
