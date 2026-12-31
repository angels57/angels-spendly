"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useT, useLocale } from "@/i18n/provider";
import { formatMoney, totalsByCurrency } from "@/lib/money";
import { useLocalHome } from "./offline-context";
import { pendingTransactions } from "@/lib/offline/submit";
import Link from "next/link";
import {
  TransactionGroups,
  type TransactionGroup,
} from "@/components/transaction-groups";
import type {
  Category,
  TransactionRow,
  SummaryRow,
  TransactionFilters,
} from "@/lib/data";
import type { CurrencyCode } from "@/lib/money";

// Agrupa por día; la etiqueta del día ("Hoy", "Mon, Oct 26") y la
// interacción (editar/borrar) van en TransactionGroups, que es cliente.
export function TransactionList({
  transactions: confirmed,
  summary,
  filters,
  children,
  categories,
  currency,
  today,
  previousPage,
  nextPage,
}: {
  transactions: TransactionRow[];
  summary: SummaryRow[];
  filters: TransactionFilters;
  children: React.ReactNode;
  categories: Category[];
  currency: CurrencyCode;
  /** Hoy (YYYY-MM-DD) en la zona horaria del usuario, para «Hoy» y «Ayer». */
  today: string;
  previousPage?: { href: string; label: string };
  nextPage?: { href: string; label: string };
}) {
  const t = useT();
  const locale = useLocale();
  const local = useLocalHome();
  const router = useRouter();
  const refreshed = useRef(new Set<string>());
  const receipts = local?.view.receipts;
  // La revisión cambia incluso cuando no hay altas. Solo una confirmación
  // nueva requiere volver a pedir la página y los totales al servidor.
  useEffect(() => {
    if (!receipts || !navigator.onLine) return;
    let changed = false;
    for (const op of receipts) {
      if (op.type !== "tx" || refreshed.current.has(op.id)) continue;
      refreshed.current.add(op.id);
      changed = true;
    }
    if (changed) router.refresh();
  }, [router, receipts]);
  const filtered = !!(filters.q || filters.categoryId);
  const queued = local
    ? pendingTransactions(local.rows, local.view, filters).filter(
        (row) => !confirmed.some((tx) => tx.id === row.id),
      )
    : [];
  const transactions = previousPage
    ? confirmed
    : [...queued, ...confirmed].sort((a, b) =>
        b.occurredOn.localeCompare(a.occurredOn),
      );
  const count = summary.reduce(
    (sum, group) => sum + group.count,
    queued.length,
  );
  const totals = totalsByCurrency([...summary, ...queued], currency);
  const groups = new Map<string, TransactionGroup>();
  for (const t of transactions) {
    const group = groups.get(t.occurredOn) ?? {
      day: t.occurredOn,
      items: [],
    };
    group.items.push(t);
    groups.set(t.occurredOn, group);
  }

  return (
    <>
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
      {children}
      {transactions.length > 0 && (
        <TransactionGroups
          today={today}
          groups={[...groups.values()]}
          categories={categories}
          currency={currency}
        />
      )}
      {(previousPage || nextPage) && (
        <nav className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-primary">
          {previousPage && (
            <Link className="py-3" href={previousPage.href} rel="prev">
              {previousPage.label}
            </Link>
          )}
          {nextPage && (
            <Link className="ml-auto py-3" href={nextPage.href} rel="next">
              {nextPage.label}
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
