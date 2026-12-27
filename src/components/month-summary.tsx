import Link from "next/link";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { homeSummary } from "@/lib/home-summary";
import type { Category, SummaryRow } from "@/lib/data";
import {
  addMonths,
  monthLabel,
  monthParam,
  monthTitle,
  parseMonthParam,
  shortMonthTitle,
} from "@/lib/dates";
import {
  formatMoney,
  percentChange,
  type CurrencyTotals,
  type CurrencyCode,
} from "@/lib/money";
import { getDictionary, getLocalHref, getLocale } from "@/i18n/server";

/** El inicio en ese mes; el actual, sin parámetro. */
async function homeHref(month: Date, now: Date) {
  const to = await getLocalHref();
  return month.getTime() === parseMonthParam(undefined, now).getTime()
    ? to("/")
    : `${to("/")}?month=${monthParam(month)}`;
}

export async function MonthSummary({
  transactions,
  categories,
  currency,
  month,
  now,
}: {
  transactions: SummaryRow[];
  categories: Category[];
  currency: CurrencyCode;
  /** Primer día del mes que se muestra. */
  month: Date;
  /** Ahora, en la zona horaria del usuario. */
  now: Date;
}) {
  const [t, locale, to] = await Promise.all([
    getDictionary(),
    getLocale(),
    getLocalHref(),
  ]);
  const currentMonth = parseMonthParam(undefined, now);
  const isCurrent = month.getTime() === currentMonth.getTime();
  const title = shortMonthTitle(month, locale, now);
  const [prevHref, nextHref] = await Promise.all([
    homeHref(addMonths(month, -1), now),
    homeHref(addMonths(month, 1), now),
  ]);
  const { spentCents, incomeCents, balanceCents, others } = homeSummary(
    transactions,
    currency,
  );
  const byCategory = new Map<
    string,
    { id: string; name: string; emoji: string; cents: number }
  >();

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  for (const tx of transactions) {
    if (tx.currency !== currency || tx.kind === "income") continue;
    const key = tx.categoryId ?? "none";
    const category = categoryById.get(key);
    const entry = byCategory.get(key) ?? {
      id: key,
      name: category?.name ?? t.common.uncategorized,
      emoji: category?.emoji ?? "💸",
      cents: 0,
    };
    entry.cents += tx.amountCents;
    byCategory.set(key, entry);
  }

  const expenses = [...byCategory.values()].sort((a, b) => b.cents - a.cents);
  const arrowClass =
    "grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/15";
  return (
    <section className="relative isolate overflow-hidden rounded-[22px] bg-[#5943cf] px-5 pt-2.5 pb-5 text-white dark:bg-[#4936ac]">
      <svg
        aria-hidden="true"
        className="absolute -top-4 -right-4 -z-10"
        width="210"
        height="160"
        viewBox="0 0 210 160"
        fill="none"
        stroke="#d5caff"
        strokeOpacity=".24"
      >
        {Array.from({ length: 18 }, (_, i) => (
          <path
            key={i}
            transform={`translate(${i * 5} ${i * 4})`}
            d="M20 -45 C 65 60 118 -18 126 47 S 163 142 250 72"
          />
        ))}
      </svg>
      <div className="-mr-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-sm font-bold">
          <CalendarDays className="size-4 shrink-0" />
          <span className="first-letter:uppercase">
            {monthTitle(month, locale)}
          </span>
        </div>
        <div className="flex">
          <Link
            href={prevHref}
            aria-label={t.filters.previousMonth}
            className={arrowClass}
          >
            <ChevronLeft size={20} />
          </Link>
          {isCurrent ? (
            <span className="grid size-11 place-items-center opacity-50">
              <ChevronRight size={20} />
            </span>
          ) : (
            <Link
              href={nextHref}
              aria-label={t.filters.nextMonth}
              className={arrowClass}
            >
              <ChevronRight size={20} />
            </Link>
          )}
        </div>
      </div>
      <h1 className="mt-1 text-sm font-semibold text-violet-100">
        {t.homeDesign.spent} · {currency}
      </h1>
      <p className="text-[clamp(2rem,10vw,2.5rem)] leading-tight font-extrabold tracking-tight [overflow-wrap:anywhere] tabular-nums">
        {formatMoney(spentCents, currency, locale)}
      </p>
      {transactions.length > 0 && (
        <details className="group mt-4 border-t border-white/25 pt-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
            <span className="sr-only">{t.homeDesign.breakdown}</span>
            <span className="flex min-w-0 flex-1 flex-wrap gap-x-6 gap-y-2 overflow-hidden [overflow-wrap:anywhere]">
              <span className="min-w-0 flex-auto">
                <span className="block text-sm text-violet-100">
                  {t.homeDesign.income}
                </span>
                <strong className="font-extrabold">
                  {formatMoney(incomeCents, currency, locale)}
                </strong>
              </span>
              <span className="relative min-w-0 flex-auto before:absolute before:inset-y-0 before:-left-3 before:border-l before:border-white/25">
                <span className="block text-sm text-violet-100">
                  {t.homeDesign.balance}
                </span>
                <strong className="font-extrabold">
                  {formatMoney(balanceCents, currency, locale)}
                </strong>
              </span>
            </span>
            <ChevronDown className="size-4 shrink-0 group-open:rotate-180" />
          </summary>
          <div className="pt-3 text-sm [overflow-wrap:anywhere]">
            {!expenses.length && !others.length && (
              <Link
                className="flex min-h-11 items-center border-t border-white/20 font-bold hover:underline"
                href={to(`/transactions?month=${monthParam(month)}`)}
              >
                {t.home.seeAll}
              </Link>
            )}
            {expenses.map((expense) => (
              <Link
                key={expense.id}
                href={to(
                  `/transactions?month=${monthParam(month)}&category=${expense.id}`,
                )}
                aria-label={t.home.seeCategory(expense.name, title)}
                className="flex min-h-11 items-center justify-between gap-2 border-t border-white/20 hover:underline"
              >
                <span>
                  {expense.emoji} {expense.name}
                </span>
                <strong>{formatMoney(expense.cents, currency, locale)}</strong>
              </Link>
            ))}
            {others.map((other) => (
              <div
                key={other.currency}
                className="border-t border-white/20 py-2"
              >
                <strong>{other.currency}</strong> · {t.homeDesign.spent}{" "}
                {formatMoney(other.spentCents, other.currency, locale)} ·{" "}
                {t.homeDesign.income}{" "}
                {formatMoney(other.incomeCents, other.currency, locale)}
              </div>
            ))}
          </div>
        </details>
      )}
      {!isCurrent && (
        <Link
          href={to("/")}
          className="mt-2 flex min-h-11 items-center text-sm font-bold underline"
        >
          {t.home.backTo(monthLabel(locale, currentMonth))}
        </Link>
      )}
    </section>
  );
}

/** "Octubre cerró en $1.240.000 · 8 % menos que septiembre", los primeros
 * días del mes, mientras el actual aún está casi vacío. */
export async function MonthClosing({
  month,
  previousMonth,
  spentCents,
  previousSpentCents,
  currency,
  now,
}: {
  month: Date;
  previousMonth: Date;
  spentCents: number;
  previousSpentCents: number;
  currency: CurrencyCode;
  now: Date;
}) {
  if (spentCents === 0) return null;
  const [t, locale, href] = await Promise.all([
    getDictionary(),
    getLocale(),
    homeHref(month, now),
  ]);
  const change = percentChange(spentCents, previousSpentCents);

  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-2xl border bg-card p-3 text-sm transition-colors hover:bg-muted"
    >
      <span className="text-2xl">🗓️</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold first-letter:uppercase">
          {t.home.closed(
            shortMonthTitle(month, locale, now),
            formatMoney(spentCents, currency, locale),
          )}
        </span>
        {change !== null && (
          <span className="text-muted-foreground">
            {t.home.vsPrevious(
              change,
              shortMonthTitle(previousMonth, locale, now),
            )}
          </span>
        )}
      </span>
      <ChevronRight className="size-5 text-muted-foreground" />
    </Link>
  );
}

/** "Además: US$ 20,00 · +12,00 €" */
export async function OtherCurrencies({
  totals,
}: {
  totals: CurrencyTotals[];
}) {
  const t = await getDictionary();
  const locale = await getLocale();
  const parts = totals.flatMap((t) => [
    ...(t.spentCents > 0
      ? [formatMoney(t.spentCents, t.currency, locale)]
      : []),
    ...(t.incomeCents > 0
      ? [`+${formatMoney(t.incomeCents, t.currency, locale)}`]
      : []),
  ]);
  return (
    <p className="text-sm text-muted-foreground">
      {t.home.otherCurrencies(parts.join(" · "))}
    </p>
  );
}
