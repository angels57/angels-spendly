import { filtersHref } from "@/lib/filters-href";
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
  // A search can leave the month; browsing always stays in one.
  const everywhere = params.all === "1" && !!(q || category);
  const filters = {
    ...(everywhere ? {} : monthRange(month)),
    q: q || undefined,
    categoryId: category || undefined,
  };
  const [categories, { transactions, hasNext }, summary] = await Promise.all([
    getCategories(list.id),
    getTransactionPage(list.id, filters, page),
    getSummary(list.id, filters),
  ]);

  function pageHref(target: number) {
    const query = new URLSearchParams({ month: monthParam(month) });
    if (q) query.set("q", q);
    if (category) query.set("category", category);
    if (everywhere) query.set("all", "1");
    if (target > 1) query.set("page", String(target));
    return to(`/transactions?${query}`);
  }

  if (page > 1 && !transactions.length) redirect(pageHref(1));

  const current = parseMonthParam(undefined, now);
  const next = addMonths(month, 1);
  const filtered = Boolean(q || category);

  return (
    <div className="ledger flex flex-col gap-3 pb-8 md:gap-4">
      <div className="desk-title">
        <h1>{t.nav.transactions}</h1>
        <Link
          className="flex min-h-11 items-center text-sm text-primary"
          href={to("/categories")}
        >
          {t.nav.categories} →
        </Link>
      </div>
      <TransactionFilters
        // Al cambiar de mes o filtro desde fuera, el buscador se reinicia.
        key={`${monthParam(month)}|${category}`}
        filters={{ month: monthParam(month), q, category, all: everywhere }}
        monthTitle={
          everywhere ? t.filters.allMonths : monthTitle(month, locale)
        }
        prevMonth={monthParam(addMonths(month, -1))}
        nextMonth={next <= current ? monthParam(next) : null}
        categories={categories}
      />

      <OfflineHome
        scope={{ userId: user.id, listId: list.id, currency: list.currency }}
      >
        <TransactionList
          summary={summary}
          filters={filters}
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
        >
          {filtered && (
            <Link
              className="flex min-h-11 items-center justify-center font-semibold text-primary"
              href={to(
                filtersHref({
                  month: monthParam(month),
                  q,
                  category,
                  all: !everywhere,
                }),
              )}
            >
              {everywhere
                ? t.filters.only(monthTitle(month, locale))
                : t.filters.everywhere}
            </Link>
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
              <ManualAdd categories={categories} currency={list.currency} />
            </div>
            <Link
              href={to("/recurring")}
              className="flex h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold hover:bg-muted min-[701px]:hidden"
            >
              <Repeat className="size-4" />
              {t.transactions.recurring}
            </Link>
          </div>
        </TransactionList>
      </OfflineHome>
    </div>
  );
}
