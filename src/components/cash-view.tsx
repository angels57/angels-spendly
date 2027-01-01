"use client";
import { GO } from "@/components/page-motion";
import { useLocalHome } from "./offline-context";
import { HeaderQueue } from "./offline-queue";
import { MonthCard } from "./month-card";
import { PersonalLoans } from "./personal-loans";
import { OutlookDialog } from "./outlook-dialog";
import { untilPayday, type Outlook } from "@/lib/outlook";
import { adviceText } from "@/i18n/assistant";
import { isUrgent, type Advice } from "@/lib/home-assistant";
import { spentCategories, type SpentCategory } from "@/lib/home-summary";
import { Dialog, DialogContent, DialogTrigger, DialogTitle } from "./ui/dialog";
import { cashLabels } from "@/i18n/cash";
import Link from "next/link";
import { useHiddenAmounts } from "@/lib/hidden-amounts";
import { ArrowRight, CalendarClock, ChevronRight } from "lucide-react";
import { useLocale, useLocalHref, useT } from "@/i18n/provider";
import {
  formatMoney,
  type CurrencyCode,
  type CurrencyTotals,
} from "@/lib/money";
import { fromISODate, dateLocale } from "@/lib/dates";

type Bill = { day: string; label: string; cents: number };
type Props = {
  hideAmounts: boolean;
  /** Money already moved to pockets: part of the balance, not of what is left. */
  pocketed: number;
  planned: Bill[];
  personal: import("@/lib/personal").PersonalLoan[] | null;
  firstUse: boolean;
  insights: Outlook | null;
  /** How last month closed, during the first days of this one. */
  closing: React.ReactNode;
  advice: Advice;
  anchor?: { date: string; opening: number };
  currency: CurrencyCode;
  today: string;
  balance: number;
  month: { expenses: number; from: string };
  categories: SpentCategory[];
  others: CurrencyTotals[];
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
  closing,
  advice,
  anchor,
  currency,
  today: serverToday,
  balance: serverBalance,
  month: serverMonth,
  categories: serverCategories,
  others,
  payday: serverPayday,
  dues: serverDues,
  savings,
  wantsLeft,
}: Props) {
  const local = useLocalHome();
  const t = useT();
  const locale = useLocale(),
    labels = cashLabels[locale],
    to = useLocalHref();
  const balance = local?.view.balanceCents ?? serverBalance;
  const personal = local?.view.loans ?? serverPersonal;
  const today = local?.today ?? serverToday;
  const dues = [
    ...(local?.view.dues ?? serverDues),
    ...planned.filter((d) => d.day > today),
  ].sort((a, b) => a.day.localeCompare(b.day));
  const spendable = balance - pocketed;
  const month = local?.view.month ?? serverMonth;
  // Entries still waiting on this device count too, in their category.
  let categories = serverCategories;
  if (local?.view.month) {
    const spent = Object.entries(local.view.spentThisMonth ?? {}).map(
      ([categoryId, cents]) => ({ categoryId, cents }),
    );
    const rest = month.expenses - spent.reduce((n, r) => n + r.cents, 0);
    categories = spentCategories(
      [...spent, { categoryId: null, cents: rest }],
      local.view.categories,
      t.common.uncategorized,
    );
  }
  const payday = local ? local.view.period?.to : serverPayday;
  const [hidden] = useHiddenAmounts(hideAmounts);
  const money = (n: number) => formatMoney(n, currency, locale);
  const amount = (n: number) => (hidden ? "••••••" : money(n));
  const date = (s: string, year = false) =>
    fromISODate(s).toLocaleDateString(dateLocale(locale), {
      day: "numeric",
      month: "short",
      ...(year ? { year: "numeric" } : {}),
    });
  // Payday bills are paid with the next income, so they stay out of this one.
  const { due, left } = untilPayday(spendable, dues, savings, payday ?? "9999");
  const answer = left < 0 ? labels.short : labels.left;
  const reserved = due + savings + pocketed;
  const notice =
    !local?.limited &&
    isUrgent(advice) &&
    !(firstUse && !dues.length && advice.kind === "setup")
      ? adviceText(advice, locale, today, amount, date)
      : null;
  const minus = (label: React.ReactNode, cents: number) =>
    cents > 0 && (
      <div>
        <dt>{label}</dt>
        <dd>−{money(cents)}</dd>
      </div>
    );
  return (
    <>
      {notice && (
        <article className="home-notice" data-advice={advice.kind}>
          <CalendarClock aria-hidden size={20} />
          <div>
            <h2>{notice.title}</h2>
            <p>{notice.body}</p>
          </div>
          <Link transitionTypes={GO} href={to(notice.path)}>
            {notice.cta}
            <ArrowRight size={17} />
          </Link>
        </article>
      )}
      <div className="home-summary">
        <MonthCard
          month={month.from}
          current={today.slice(0, 8) + "01"}
          currency={currency}
          expenses={month.expenses}
          categories={categories}
          others={others}
          hideAmounts={hideAmounts}
          offline={local?.limited}
        >
          <Dialog>
            <DialogTrigger disabled={hidden} className="balance-trigger">
              <span>
                {payday ? answer : labels.actual}
                <small>
                  {payday ? labels.payday(date(payday)) : date(today)}
                </small>
              </span>
              <b className={(payday ? left : balance) < 0 ? "outflow" : ""}>
                {amount(payday ? Math.abs(left) : balance)}
              </b>
              <ChevronRight size={18} />
            </DialogTrigger>
            <DialogContent className="max-h-[88dvh] overflow-y-auto overscroll-contain p-5 sm:max-w-md">
              <DialogTitle className="pr-8 text-xl font-extrabold">
                {payday ? labels.how : labels.actual}
              </DialogTitle>
              <dl className="cash-sum">
                <div>
                  <dt>
                    {labels.actual}
                    <small>
                      {anchor
                        ? labels.opening +
                          " " +
                          date(anchor.date, true) +
                          " · " +
                          money(anchor.opening)
                        : labels.historyTotal}
                    </small>
                  </dt>
                  <dd className={balance < 0 ? "text-destructive" : ""}>
                    {money(balance)}
                  </dd>
                </div>
                {minus(
                  <>
                    {labels.bills}
                    {!local?.limited && (
                      <Link href={to("/recurring")}>{labels.agenda}</Link>
                    )}
                  </>,
                  due,
                )}
                {minus(labels.savings, savings)}
                {minus(labels.pocketed, pocketed)}
                {(payday || reserved > 0) && (
                  <div className="cash-total">
                    <dt>{payday ? answer : labels.after}</dt>
                    <dd className={left < 0 ? "text-destructive" : ""}>
                      {money(payday ? Math.abs(left) : left)}
                    </dd>
                  </div>
                )}
              </dl>
              {!local?.limited && (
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
            </DialogContent>
          </Dialog>
        </MonthCard>
        {closing}
        {!hidden && <HeaderQueue />}
        {/* Plan → Loans needs a connection: without one they stay at hand here. */}
        {!hidden && local?.limited && (
          <PersonalLoans
            loans={personal}
            currency={currency}
            today={today}
            balance={balance}
          />
        )}
      </div>
    </>
  );
}
