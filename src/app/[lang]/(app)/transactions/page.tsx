import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Repeat } from "lucide-react";
import { z } from "zod";
import { TransactionsSkeleton } from "@/components/skeletons";
import { OfflineHome } from "@/components/offline-home";
import { ManualAdd } from "@/components/manual-add";
import { TransactionFilters } from "@/components/transaction-filters";
import { TransactionList } from "@/components/transaction-list";
import {
  getActiveList,
  getCurrentUser,
  getCategories,
  getTransactionPage,
  getSummary,
} from "@/lib/data";
import {
  addMonths,
  monthParam,
  monthRange,
  monthTitle,
  parseMonthParam,
} from "@/lib/dates";
import { toISODate } from "@/lib/parser";
import { userNow } from "@/lib/today";
import { formatMoney, totalsByCurrency } from "@/lib/money";
import { getDictionary, getLocalHref, getLocale } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).meta.transactions };
}

export default function TransactionsPage({
  searchParams,
}: PageProps<"/[lang]/transactions">) {
  return (
    <Suspense fallback={<TransactionsSkeleton />}>
      <TransactionsView searchParams={searchParams} />
    </Suspense>
  );
}

async function TransactionsView({
  searchParams,
}: Pick<PageProps<"/[lang]/transactions">, "searchParams">) {
  const [to, t] = await Promise.all([getLocalHref(), getDictionary()]);
  const locale = await getLocale();
  // El mes por defecto depende de la fecha actual.
  await connection();
  const [params, now] = await Promise.all([searchParams, userNow()]);
  const month = parseMonthParam(params.month, now);
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  // Un id inválido haría fallar la consulta: se ignora.
  const category =
    params.category === "none" || z.uuid().safeParse(params.category).success
      ? (params.category as string)
      : "";

  const [list, user] = await Promise.all([getActiveList(), getCurrentUser()]);
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(42949672)
    .catch(1)
    .parse(typeof params.page === "string" ? params.page : undefined);
  const filters = {
    ...monthRange(month),
    q: q || undefined,
    categoryId: category || undefined,
  };
  const [categories, { transactions, hasNext }, summary] = await Promise.all([
    getCategories(list.id),
    getTransactionPage(list.id, filters, page),
    getSummary(list.id, filters),
  ]);
  const count = summary.reduce((sum, group) => sum + group.count, 0);
  function pageHref(target: number) {
    const query = new URLSearchParams({ month: monthParam(month) });
    if (q) query.set("q", q);
    if (category) query.set("category", category);
    if (target > 1) query.set("page", String(target));
    return to(`/transactions?${query}`);
  }

  if (page > 1 && !transactions.length) redirect(pageHref(1));

  const totals = totalsByCurrency(summary, list.currency);

  const current = parseMonthParam(undefined, now);
  const next = addMonths(month, 1);
  const filtered = Boolean(q || category);

  return (
    <div className="ledger flex flex-col gap-3 pb-8 md:gap-4">
      <div className="desk-title">
        <h2>{t.nav.transactions}</h2>
        <Link className="text-sm text-primary" href={to("/categories")}>
          {t.nav.categories} →
        </Link>
      </div>
      <TransactionFilters
        // Al cambiar de mes o filtro desde fuera, el buscador se reinicia.
        key={`${monthParam(month)}|${category}`}
        filters={{ month: monthParam(month), q, category }}
        monthTitle={monthTitle(month, locale)}
        prevMonth={monthParam(addMonths(month, -1))}
        nextMonth={next <= current ? monthParam(next) : null}
        categories={categories}
      />

      {count > 0 && (
        <section
          aria-label={t.listDesign.summary}
          className="space-y-2 text-sm"
        >
          <p className="text-muted-foreground">{t.transactions.count(count)}</p>
          {totals.map(({ currency, spentCents, incomeCents }) => (
            <div key={currency} className="border-b pb-2">
              <h3 className="mb-1 font-bold">{currency}</h3>
              <dl className="flex flex-wrap justify-between gap-2 tabular-nums">
                <div>
                  <dt className="text-muted-foreground">{t.common.incomes}</dt>
                  <dd className="font-bold text-emerald-700 dark:text-emerald-400">
                    {incomeCents > 0 && "+"}
                    {formatMoney(incomeCents, currency, locale)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t.common.expenses}</dt>
                  <dd className="font-bold">
                    {formatMoney(spentCents, currency, locale)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    {t.listDesign.balance}
                  </dt>
                  <dd className="font-bold">
                    {formatMoney(incomeCents - spentCents, currency, locale)}
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </section>
      )}
      {count === 0 && (
        <p role="status" className="text-center text-sm text-muted-foreground">
          {filtered ? t.transactions.noMatches : t.transactions.emptyMonth}
        </p>
      )}
      {filtered && (
        <Link
          className="flex min-h-11 items-center justify-center font-semibold text-primary"
          href={to(`/transactions?month=${monthParam(month)}`)}
        >
          {t.listDesign.clear}
        </Link>
      )}
      <div className="flex flex-wrap gap-2">
        <div className="grow lg:grow-0">
          <OfflineHome
            scope={{
              userId: user.id,
              listId: list.id,
              currency: list.currency,
            }}
          >
            <ManualAdd categories={categories} currency={list.currency} />
          </OfflineHome>
        </div>
        <Link
          href={to("/recurring")}
          className="flex h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold hover:bg-muted min-[701px]:hidden"
        >
          <Repeat className="size-4" />
          {t.transactions.recurring}
        </Link>
      </div>

      <TransactionList
        transactions={transactions}
        categories={categories}
        currency={list.currency}
        today={toISODate(now)}
        previousPage={
          page > 1
            ? { href: pageHref(page - 1), label: t.filters.previousPage }
            : undefined
        }
        nextPage={
          hasNext
            ? { href: pageHref(page + 1), label: t.filters.nextPage }
            : undefined
        }
      />
    </div>
  );
}
