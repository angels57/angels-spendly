import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { DashboardSkeleton } from "@/components/skeletons";
import { PayPanel } from "@/components/pay-panel";
import { BudgetProgress } from "@/components/budget-progress";
import { MonthClosing, MonthSummary } from "@/components/month-summary";
import { DashboardFeed } from "@/components/dashboard-feed";
import {
  getActiveList,
  getCategories,
  getCategoryHistory,
  getTransactions,
  getSummary,
  type SummaryRow,
} from "@/lib/data";
import { budgetStatuses, spentByCategory } from "@/lib/budgets";
import {
  addMonths,
  homeMonth,
  monthParam,
  monthRange,
  parseMonthParam,
  shortMonthTitle,
} from "@/lib/dates";
import { totalsByCurrency } from "@/lib/money";
import { getDictionary, getLocalHref, getLocale } from "@/i18n/server";
import { toISODate } from "@/lib/parser";
import { userNow } from "@/lib/today";

const RECENT_LIMIT = 20;
/** Los primeros días del mes, el inicio muestra cómo cerró el anterior. */
const CLOSING_DAYS = 5;

export default function Home({ searchParams }: PageProps<"/[lang]">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({
  searchParams,
}: Pick<PageProps<"/[lang]">, "searchParams">) {
  const [to, t, locale] = await Promise.all([
    getLocalHref(),
    getDictionary(),
    getLocale(),
  ]);
  // "Hoy" y "este mes" dependen de la hora: se calculan en cada request.
  await connection();
  const [list, now, params] = await Promise.all([
    getActiveList(),
    userNow(),
    searchParams,
  ]);
  const currentMonth = parseMonthParam(undefined, now);
  // ?month= elige el mes del resumen y los presupuestos. Los recientes y el
  // quick add siguen siendo de hoy.
  const month = homeMonth(params.month, now);
  const isCurrent = month.getTime() === currentMonth.getTime();
  const lastMonth = addMonths(currentMonth, -1);
  const monthBefore = addMonths(currentMonth, -2);
  const showClosing = isCurrent && now.getDate() <= CLOSING_DAYS;

  const [
    categories,
    monthTransactions,
    currentTransactions,
    closing,
    recent,
    history,
  ] = await Promise.all([
    getCategories(list.id),
    getSummary(list.id, monthRange(month)),
    isCurrent ? null : getSummary(list.id, monthRange(currentMonth)),
    // El mes pasado y el anterior, para compararlos.
    showClosing
      ? Promise.all([
          getSummary(list.id, monthRange(lastMonth)),
          getSummary(list.id, monthRange(monthBefore)),
        ])
      : null,
    getTransactions(list.id, { limit: RECENT_LIMIT }),
    getCategoryHistory(list.id),
  ]);

  // Los presupuestos están en la moneda principal.
  const expenses = (transactions: SummaryRow[]) =>
    transactions.filter(
      (tx) => tx.kind !== "income" && tx.currency === list.currency,
    );
  const spentIn = (rows: SummaryRow[]) =>
    totalsByCurrency(rows, list.currency)[0].spentCents;

  return (
    <>
      {closing && (
        <MonthClosing
          month={lastMonth}
          previousMonth={monthBefore}
          spentCents={spentIn(closing[0])}
          previousSpentCents={spentIn(closing[1])}
          currency={list.currency}
          now={now}
        />
      )}
      <MonthSummary
        transactions={monthTransactions}
        categories={categories}
        currency={list.currency}
        month={month}
        now={now}
      />
      {isCurrent && (
        <Suspense fallback={null}>
          <PayPanel
            listId={list.id}
            currency={list.currency}
            now={now}
            categories={categories}
            month={monthTransactions}
          />
        </Suspense>
      )}
      <BudgetProgress
        statuses={budgetStatuses(categories, expenses(monthTransactions))}
        categories={categories}
        currency={list.currency}
        pastMonth={isCurrent ? undefined : shortMonthTitle(month, locale, now)}
      />
      <DashboardFeed
        recent={recent}
        more={
          recent.length === RECENT_LIMIT && (
            <Link
              href={to("/transactions")}
              className="text-center text-sm font-semibold text-primary"
            >
              {t.home.seeAll}
            </Link>
          )
        }
        categories={categories}
        history={history}
        currency={list.currency}
        today={toISODate(now)}
        month={monthParam(currentMonth)}
        spentThisMonth={spentByCategory(
          expenses(currentTransactions ?? monthTransactions),
        )}
      />
    </>
  );
}
