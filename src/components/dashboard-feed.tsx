"use client";
import { GO } from "@/components/page-motion";
import { useLocalHome } from "./offline-context";

import { useOptimistic, useRef } from "react";
import { pendingTransactions } from "@/lib/offline/submit";
import { ManualAdd } from "./manual-add";
import { QuickAdd } from "@/components/quick-add";
import { TransactionGroups } from "@/components/transaction-groups";
import { QuickDock, useWide } from "@/components/quick-dock";
import { CornerDownLeft } from "lucide-react";
import Link from "next/link";

import { useHiddenAmounts } from "@/lib/hidden-amounts";
import { useT, useLocalHref } from "@/i18n/provider";
import type { Category, TransactionRow } from "@/lib/data";
import type { CurrencyCode } from "@/lib/money";
import type { CategoryHistory } from "@/lib/parser";

/**
 * Movimientos recientes + quick add del inicio. Comparten estado para el
 * guardado instantáneo: el gasto aparece en la lista ("Guardando…") en
 * cuanto se envía; al confirmarse, refresh() trae la fila real en la misma
 * transición y la optimista desaparece sin parpadeo. Si falla, React la
 * quita sola y el quick add devuelve el texto.
 */
export function DashboardFeed({
  owner,
  personal,
  payday,
  hideAmounts,
  recent: serverRecent,
  firstUse: serverFirstUse,
  selectedMonth,
  categories: serverCategories,
  history,
  currency,
  today: serverToday,
  month,
  spentThisMonth,
}: {
  owner: string;
  personal: import("@/lib/personal").PersonalLoan[] | null;
  hideAmounts: boolean;
  payday?: string;
  recent: TransactionRow[];
  firstUse: boolean;
  selectedMonth: string;
  categories: Category[];
  history: CategoryHistory;
  currency: CurrencyCode;
  /** Hoy (YYYY-MM-DD) en la zona horaria del usuario. */
  today: string;
  month: string;
  spentThisMonth: Record<string, number>;
}) {
  const local = useLocalHome();
  const [hidden] = useHiddenAmounts(hideAmounts);
  const today = local?.today ?? serverToday;
  const categories = local?.view.categories ?? serverCategories;
  let recent = serverRecent;
  let firstUse = serverFirstUse;
  if (local && selectedMonth === month) {
    const { view, rows } = local;

    recent = [
      ...pendingTransactions(rows, view),
      ...view.recent.map((tx) => ({
        ...tx,
        occurredOn: tx.date,
        category: categories.find((c) => c.id === tx.categoryId) ?? null,
        recurring: false,
      })),
    ];
    firstUse = firstUse && !view.loans.length;
  }
  const wide = useWide();
  const t = useT();
  const to = useLocalHref();
  const entry = useRef<{ fill: (value: string) => void }>(null);
  const [transactions, addOptimistic] = useOptimistic(
    recent,
    (current, added: TransactionRow) =>
      // Más reciente primero; una fecha pasada ("ayer") cae en su día.
      [added, ...current].sort((a, b) =>
        b.occurredOn.localeCompare(a.occurredOn),
      ),
  );

  return (
    <div className="home-feed">
      {/* First in the page, as it looks on wide screens. */}
      <QuickDock inline={wide}>
        <QuickAdd
          key={owner}
          owner={owner}
          personal={personal}
          today={today}
          payday={payday}
          ref={entry}
          pastMonth={month !== selectedMonth}
          categories={categories}
          history={history}
          currency={currency}
          month={month}
          spentThisMonth={spentThisMonth}
          onOptimistic={(tx) => {
            if (tx.occurredOn.startsWith(selectedMonth)) addOptimistic(tx);
          }}
        />
      </QuickDock>
      {local && <ManualAdd categories={categories} currency={currency} />}
      {firstUse && !transactions.length ? (
        <section className="flex flex-1 flex-col items-center justify-center py-4 text-center">
          <svg
            className="mx-auto"
            aria-hidden="true"
            width="146"
            height="116"
            viewBox="0 0 146 116"
          >
            <ellipse cx="71" cy="67" rx="61" ry="45" fill="#f1edff" />
            <g transform="rotate(-9 72 62)">
              <rect
                x="31"
                y="32"
                width="83"
                height="56"
                rx="13"
                fill="#5943cf"
              />
              <path d="M31 50h83" stroke="#3822a1" strokeWidth="9" />
              <rect x="42" y="67" rx="2" width="13" height="9" fill="#ffcf62" />
            </g>
            <g transform="rotate(10 87 57)">
              <path
                d="M64 20H115V97L106 91L98 97L90 91L82 97L73 91L64 97Z"
                fill="white"
                stroke="#a292eb"
                strokeWidth="2"
              />
              <path
                d="M76 38H103M76 49H95M76 60H103M76 75H89"
                stroke="#7060db"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </g>
            <path
              d="M36 5L39 15L49 18L39 21L36 31L33 21L23 18L33 15Z"
              fill="#edb63b"
            />
          </svg>
          <h2 className="mt-3 text-2xl font-extrabold tracking-tight">
            {t.homeDesign.first}
          </h2>
          <p className="mt-2 max-w-[268px] text-muted-foreground">
            {t.homeDesign.hint}
          </p>
          <button
            type="button"
            className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary/10 px-4 py-3 font-extrabold text-primary hover:bg-primary/15"
            onClick={() => entry.current?.fill(t.homeDesign.example)}
          >
            <CornerDownLeft size={17} /> {t.homeDesign.tryExample}
          </button>
          {!payday && (
            <Link
              className="mt-2 flex min-h-11 items-center font-bold text-primary"
              href={to("/plan/edit")}
            >
              {t.homeDesign.setup}
            </Link>
          )}
        </section>
      ) : (
        <div className="px-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold tracking-tight sm:text-[1.1875rem]">
              {t.homeDesign.recent}
            </h2>
            {!local?.limited && (
              <Link
                className="flex min-h-11 shrink-0 items-center font-extrabold text-primary hover:underline"
                aria-label={t.home.seeAll}
                transitionTypes={GO}
                href={to(`/transactions?month=${selectedMonth}`)}
              >
                {t.homeDesign.all}
              </Link>
            )}
          </div>
          {transactions.length ? (
            <TransactionGroups
              recent
              hidden={hidden}
              groups={[
                {
                  day: selectedMonth,
                  items: local?.limited
                    ? transactions
                    : transactions.slice(0, 3),
                },
              ]}
              categories={categories}
              currency={currency}
              today={today}
            />
          ) : (
            <p className="py-6 text-center text-muted-foreground">
              {t.homeDesign.empty}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
