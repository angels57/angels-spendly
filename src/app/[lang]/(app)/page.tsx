import { PageMotion } from "@/components/page-motion";
import { OfflineHome } from "@/components/offline-home";
import { getCurrentUser } from "@/lib/data";
import { getPersonal } from "@/lib/personal-data";
import { getPayPlan } from "@/lib/data";
import { payPeriod } from "@/lib/pay-plan";
import { cookies } from "next/headers";
import { HIDE_AMOUNTS } from "@/lib/hide-cookie";
import { getDictionary } from "@/i18n/server";
import { Suspense } from "react";
import { connection } from "next/server";
import { DashboardSkeleton } from "@/components/skeletons";
import { CashDashboard } from "@/components/cash-dashboard";

import { MonthCard, MonthClosing } from "@/components/month-card";
import { homeSummary, spentCategories } from "@/lib/home-summary";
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

const RECENT_LIMIT = 3;
/** Los primeros días del mes, el inicio muestra cómo cerró el anterior. */
const CLOSING_DAYS = 5;

export default function Home({ searchParams }: PageProps<"/[lang]">) {
  return (
    <PageMotion>
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </PageMotion>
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

  const [personal, { data: plan }] = await Promise.all([
    getPersonal(list.id, list.currency),
    getPayPlan(list.id, list.currency),
  ]);
  const firstUse =
    !personal?.length &&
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

  const [user, dict, store] = await Promise.all([
    getCurrentUser(),
    getDictionary(),
    cookies(),
  ]);
  const hideAmounts = store.get(HIDE_AMOUNTS)?.value === "1";
  const totals = homeSummary(monthTransactions, list.currency);
  const card = (
    <MonthCard
      month={toISODate(month)}
      current={toISODate(currentMonth)}
      currency={list.currency}
      expenses={totals.spentCents}
      categories={spentCategories(
        expenses(monthTransactions).map((tx) => ({
          categoryId: tx.categoryId,
          cents: tx.amountCents,
        })),
        categories,
        dict.common.uncategorized,
      )}
      others={totals.others}
      summary={{ income: totals.incomeCents, balance: totals.balanceCents }}
      hideAmounts={hideAmounts}
    />
  );
  return (
    <OfflineHome
      scope={{ userId: user.id, listId: list.id, currency: list.currency }}
    >
      <h1 className="sr-only">{dict.nav.home}</h1>
      <div className={isCurrent ? "home-layout" : "home-past"}>
        {isCurrent ? (
          <CashDashboard
            firstUse={firstUse}
            list={list}
            now={now}
            categories={categories}
            others={totals.others}
            fallback={card}
            closing={
              closing && (
                <MonthClosing
                  month={toISODate(lastMonth)}
                  spentCents={spentIn(closing[0])}
                  previousSpentCents={spentIn(closing[1])}
                  currency={list.currency}
                  hideAmounts={hideAmounts}
                />
              )
            }
          />
        ) : (
          card
        )}
        <DashboardFeed
          owner={user.id}
          hideAmounts={hideAmounts}
          personal={personal}
          payday={plan ? payPeriod(now, plan).to : undefined}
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
    </OfflineHome>
  );
}
