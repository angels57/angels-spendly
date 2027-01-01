"use client";
import { GO, BACK, PageMotion, VioletCard } from "@/components/page-motion";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ReceiptText,
  TriangleAlert,
} from "lucide-react";
import { cashLabels } from "@/i18n/cash";
import { spending } from "@/i18n/spending";
import { assistantText } from "@/i18n/assistant";
import { useLocale, useLocalHref, useT } from "@/i18n/provider";
import {
  addMonths,
  fromISODate,
  monthLabel,
  monthParam,
  monthTitle,
  shortMonthTitle,
} from "@/lib/dates";
import { useHiddenAmounts } from "@/lib/hidden-amounts";
import type { SpentCategory } from "@/lib/home-summary";
import {
  formatMoney,
  percentChange,
  type CurrencyCode,
  type CurrencyTotals,
} from "@/lib/money";

const TOP = 3;
const MASK = "••••••";

/** The month's spending: the one violet card on Home, for any month. */
export function MonthCard({
  month,
  current,
  currency,
  expenses,
  categories,
  others,
  summary,
  hideAmounts,
  offline = false,
  children,
}: {
  /** First day of the month shown and of the current one (YYYY-MM-DD). */
  month: string;
  current: string;
  currency: CurrencyCode;
  expenses: number;
  categories: SpentCategory[];
  others: CurrencyTotals[];
  /** Income and balance, only for months already closed. */
  summary?: { income: number; balance: number };
  hideAmounts: boolean;
  /** Without a connection other pages cannot open, so nothing links to them. */
  offline?: boolean;
  children?: ReactNode;
}) {
  const t = useT();
  const locale = useLocale();
  const to = useLocalHref();
  const labels = cashLabels[locale];
  const [hidden, setHidden] = useHiddenAmounts(hideAmounts);
  const [all, setAll] = useState(false);
  const amount = (
    cents: number,
    code: CurrencyTotals["currency"] = currency,
  ) => (hidden ? MASK : formatMoney(cents, code, locale));
  const shown = fromISODate(month);
  const param = month.slice(0, 7);
  const past = month < current;
  const href = (delta: number) => {
    const target = monthParam(addMonths(shown, delta));
    return target === current.slice(0, 7)
      ? to("/")
      : to("/") + "?month=" + target;
  };
  const arrow = "grid size-11 place-items-center rounded-full";
  // Limits have no history: a closed month is not judged with today's.
  const isOver = (c: SpentCategory) => !past && c.over > 0;
  const top = categories.filter((c, i) => i < TOP || isOver(c));
  const shownCategories = all ? categories : top;
  const extra = others.flatMap((o) => [
    ...(o.spentCents > 0 ? [amount(o.spentCents, o.currency)] : []),
    ...(o.incomeCents > 0 ? ["+" + amount(o.incomeCents, o.currency)] : []),
  ]);
  return (
    <VioletCard>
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
          aria-label={assistantText[locale][hidden ? "show" : "hide"]}
          onClick={() => setHidden(!hidden)}
        >
          {hidden ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
        <div className="spend-main">
          <h2>
            <ReceiptText size={18} />
            {labels.monthExpenses}
          </h2>
          <div className="spend-month">
            {!offline && (
              <Link
                className={arrow}
                transitionTypes={BACK}
                href={href(-1)}
                aria-label={t.filters.previousMonth}
              >
                <ChevronLeft size={18} />
              </Link>
            )}
            <span className="first-letter:uppercase">
              {monthTitle(shown, locale)}
            </span>
            {!offline && past && (
              <Link
                className={arrow}
                transitionTypes={GO}
                href={href(1)}
                aria-label={t.filters.nextMonth}
              >
                <ChevronRight size={18} />
              </Link>
            )}
          </div>
          <PageMotion key={param}>
            <strong>{amount(expenses)}</strong>
            {extra.length > 0 && (
              <p className="spend-caption">
                {t.home.otherCurrencies(extra.join(" · "))}
              </p>
            )}
            {categories.length ? (
              <>
                <ul className="spend-categories">
                  {shownCategories.map((c, i) => {
                    const body = (
                      <>
                        <span aria-hidden className="spend-emoji">
                          {c.emoji}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="min-w-0">{c.name}</span>
                            <b>{amount(c.cents)}</b>
                          </span>
                          {isOver(c) && (
                            <span className="spend-over">
                              <TriangleAlert aria-hidden size={14} />
                              {hidden
                                ? spending[locale].over
                                : t.budgets.over(amount(c.over))}
                            </span>
                          )}
                          {!hidden && (
                            <span aria-hidden className="spend-bar">
                              <span
                                className="bar-fill"
                                style={{
                                  ["--p" as string]: Math.min(
                                    100,
                                    (100 * c.cents) / expenses,
                                  ),
                                }}
                              />
                            </span>
                          )}
                        </span>
                      </>
                    );
                    return (
                      <li
                        key={c.id}
                        className={
                          i >= top.length ? "animate-swap-in" : undefined
                        }
                      >
                        {offline ? (
                          <div>{body}</div>
                        ) : (
                          <Link
                            transitionTypes={GO}
                            href={to(
                              `/transactions?month=${param}&category=${c.id}`,
                            )}
                          >
                            {body}
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {categories.length > top.length && (
                  <button
                    type="button"
                    className="spend-more"
                    aria-expanded={all}
                    onClick={() => setAll(!all)}
                  >
                    {all ? labels.fewerCategories : labels.allCategories}
                    <ChevronDown
                      size={17}
                      className={
                        "transition-transform duration-200 " +
                        (all ? "rotate-180" : "")
                      }
                    />
                  </button>
                )}
              </>
            ) : (
              <p className="spend-caption">
                {past
                  ? t.home.emptyPast(monthLabel(locale, shown))
                  : labels.noExpenses}
              </p>
            )}
          </PageMotion>
        </div>
        {summary && (
          <p className="spend-foot">
            <span>
              {t.homeDesign.income} <b>{amount(summary.income)}</b>
            </span>
            <span>
              {t.homeDesign.balance} <b>{amount(summary.balance)}</b>
            </span>
          </p>
        )}
        {past && !offline && (
          <Link
            transitionTypes={GO}
            href={to("/")}
            className="mt-2 flex min-h-11 items-center text-sm font-bold underline"
          >
            {t.home.backTo(monthLabel(locale, fromISODate(current)))}
          </Link>
        )}
        {children}
      </section>
    </VioletCard>
  );
}

/** "Octubre cerró en $1.240.000 · 8 % menos que septiembre", los primeros
 * días del mes, mientras el actual aún está casi vacío. */
export function MonthClosing({
  month,
  spentCents,
  previousSpentCents,
  currency,
  hideAmounts,
}: {
  month: string;
  spentCents: number;
  previousSpentCents: number;
  currency: CurrencyCode;
  hideAmounts: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const to = useLocalHref();
  const [hidden] = useHiddenAmounts(hideAmounts);
  if (spentCents === 0) return null;
  const closed = fromISODate(month);
  const change = percentChange(spentCents, previousSpentCents);
  return (
    <Link
      transitionTypes={BACK}
      href={to("/") + "?month=" + month.slice(0, 7)}
      className="flex items-center gap-3 rounded-2xl border bg-card p-3 text-sm transition-colors hover:bg-muted"
    >
      <span aria-hidden className="text-2xl">
        🗓️
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold first-letter:uppercase">
          {t.home.closed(
            shortMonthTitle(closed, locale),
            hidden ? MASK : formatMoney(spentCents, currency, locale),
          )}
        </span>
        {change !== null && (
          <span className="text-muted-foreground">
            {t.home.vsPrevious(
              change,
              shortMonthTitle(addMonths(closed, -1), locale),
            )}
          </span>
        )}
      </span>
      <ChevronRight className="size-5 text-muted-foreground" />
    </Link>
  );
}
