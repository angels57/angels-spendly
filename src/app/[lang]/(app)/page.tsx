import { HomeTasks } from "@/components/home-tasks";
import { PayPanel } from "@/components/pay-panel";
import { cashLabels } from "@/i18n/cash";
import { Suspense } from "react";
import { connection } from "next/server";
import { DashboardSkeleton } from "@/components/skeletons";
import { CashDashboard } from "@/components/cash-dashboard";
import { getLocale } from "@/i18n/server";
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
import { spentByCategory } from "@/lib/budgets";
import {
  addMonths,
  homeMonth,
  monthParam,
  monthRange,
  parseMonthParam,
} from "@/lib/dates";
import { totalsByCurrency } from "@/lib/money";
import { toISODate } from "@/lib/parser";
import { userNow } from "@/lib/today";

const RECENT_LIMIT = 7;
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
  // "Hoy" y "este mes" dependen de la hora: se calculan en cada request.
  await connection();
  const [list, now, params] = await Promise.all([
    getActiveList(),
    userNow(),
    searchParams,
  ]);
  const currentMonth = parseMonthParam(undefined, now);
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
    getTransactions(list.id, { ...monthRange(month), limit: RECENT_LIMIT }),
    getCategoryHistory(list.id),
  ]);

  const firstUse =
    isCurrent &&
    !monthTransactions.length &&
    (await getTransactions(list.id, { limit: 1 })).length === 0;

  // Los presupuestos están en la moneda principal.
  const expenses = (transactions: SummaryRow[]) =>
    transactions.filter(
      (tx) => tx.kind !== "income" && tx.currency === list.currency,
    );
  const spentIn = (rows: SummaryRow[]) =>
    totalsByCurrency(rows, list.currency)[0].spentCents;

  return (
    <div className={isCurrent ? "home-layout" : "home-past"}>
      {isCurrent && <CashDashboard list={list} now={now} />}
      {isCurrent ? (
        <details className="home-history group">
          <summary className="cursor-pointer py-2 text-sm font-bold text-primary">
            {cashLabels[await getLocale()].history}
          </summary>
          <MonthSummary
            transactions={monthTransactions}
            categories={categories}
            currency={list.currency}
            month={month}
            now={now}
          />
        </details>
      ) : (
        <MonthSummary
          transactions={monthTransactions}
          categories={categories}
          currency={list.currency}
          month={month}
          now={now}
        />
      )}
      {isCurrent && (
        <Suspense fallback={null}>
          <div className="home-margin">
            <PayPanel
              compact
              listId={list.id}
              currency={list.currency}
              now={now}
              categories={categories}
              month={monthTransactions}
            />
          </div>{" "}
        </Suspense>
      )}
      {isCurrent && (
        <Suspense fallback={null}>
          <HomeTasks />
        </Suspense>
      )}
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
      <DashboardFeed
        recent={recent}
        firstUse={firstUse}
        selectedMonth={monthParam(month)}
        categories={categories}
        history={history}
        currency={list.currency}
        today={toISODate(now)}
        month={monthParam(currentMonth)}
        spentThisMonth={spentByCategory(
          expenses(currentTransactions ?? monthTransactions),
        )}
      />
    </div>
  );
}
