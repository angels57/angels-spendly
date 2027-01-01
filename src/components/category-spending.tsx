"use client";
import { GO } from "@/components/page-motion";
import Link from "next/link";
import { useState, useTransition } from "react";
import { ChevronRight, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { saveLimit } from "@/app/[lang]/(app)/categories/actions";
import { spending } from "@/i18n/spending";
import { useLocale, useLocalHref, useT } from "@/i18n/provider";
import { categorySpending } from "@/lib/budgets";
import type { Category, SummaryRow, TransactionFilters } from "@/lib/data";
import { filtersHref } from "@/lib/filters-href";
import { nearLimit } from "@/lib/home-assistant";
import {
  formatAmountInput,
  formatMoney,
  totalsByCurrency,
  type CurrencyCode,
} from "@/lib/money";
import { SAVED_FEEDBACK_MS, pause } from "@/lib/motion";
import { pendingTransactions } from "@/lib/offline/submit";
import { parseAmount } from "@/lib/parser";
import { NO_CATEGORY_COLOR } from "@/lib/schemas";
import { AmountInput } from "./amount-input";
import { BudgetMeter } from "./budget-meter";
import { FormFooter } from "./form-footer";
import { useLocalHome } from "./offline-context";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "./ui/drawer";

/** The month by category: what was spent, its limit and a way to change it. */
export function CategorySpending({
  month,
  past,
  summary,
  filters,
  categories,
  currency,
}: {
  /** YYYY-MM */
  month: string;
  past: boolean;
  summary: SummaryRow[];
  filters: TransactionFilters;
  categories: Category[];
  currency: CurrencyCode;
}) {
  const t = useT();
  const locale = useLocale();
  const to = useLocalHref();
  const s = spending[locale];
  const local = useLocalHome();
  const [editing, setEditing] = useState<Category | null>(null);
  const all = [
    ...summary,
    ...(local ? pendingTransactions(local.rows, local.view, filters) : []),
  ];
  const [totals, ...others] = totalsByCurrency(all, currency);
  const money = (cents: number, code: string = currency) =>
    formatMoney(cents, code, locale);
  const rows = (kind: "expense" | "income") =>
    categorySpending(
      categories,
      all.filter((r) => r.kind === kind && r.currency === currency),
      kind,
    );
  const sections = [
    {
      kind: "expense" as const,
      title: t.common.expenses,
      total: totals.spentCents,
      rows: rows("expense"),
    },
    {
      kind: "income" as const,
      title: t.common.incomes,
      total: totals.incomeCents,
      rows: rows("income"),
    },
  ];
  const extra = others.flatMap((o) => [
    ...(o.spentCents > 0 ? [money(o.spentCents, o.currency)] : []),
    ...(o.incomeCents > 0 ? ["+" + money(o.incomeCents, o.currency)] : []),
  ]);
  return (
    <>
      {!sections[0].rows.length && (
        <p role="status" className="text-center text-sm text-muted-foreground">
          {s.empty}
        </p>
      )}
      {sections.map(
        (section) =>
          section.rows.length > 0 && (
            <section key={section.kind} aria-label={section.title}>
              <h2 className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2 font-bold">
                {section.title}
                <span
                  className={
                    "text-lg font-extrabold tabular-nums " +
                    (section.kind === "income" ? "text-income" : "")
                  }
                >
                  {section.kind === "income" && "+"}
                  {money(section.total)}
                </span>
              </h2>
              <ul data-private className="category-spending divide-y">
                {section.rows.map(({ category, cents, limit }) => {
                  const name = category?.name ?? t.common.uncategorized;
                  const over = limit !== null && cents > limit;
                  return (
                    <li
                      key={category?.id ?? "none"}
                      className="flex items-center gap-1"
                    >
                      <Link
                        transitionTypes={GO}
                        href={to(
                          filtersHref({
                            month,
                            q: "",
                            category: category?.id ?? "none",
                          }),
                        )}
                        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-1 py-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                      >
                        <span
                          aria-hidden
                          className="flex size-10 shrink-0 items-center justify-center rounded-2xl text-lg"
                          style={{
                            background: category?.color ?? NO_CATEGORY_COLOR,
                          }}
                        >
                          {category?.emoji ?? "💸"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                            <span className="font-semibold wrap-anywhere">
                              {name}
                            </span>
                            <b className="whitespace-nowrap tabular-nums">
                              {money(cents)}
                            </b>
                          </span>
                          {limit !== null && (
                            <>
                              <span className="my-1.5 block">
                                <BudgetMeter
                                  label={`${name}: ${t.budgets.spentOf(money(cents), money(limit))}`}
                                  ratio={cents / limit}
                                  near={nearLimit(cents, limit)}
                                />
                              </span>
                              <span className="flex flex-wrap justify-between gap-x-3 text-sm text-muted-foreground tabular-nums">
                                <span
                                  className={
                                    over ? "font-bold text-destructive" : ""
                                  }
                                >
                                  {over
                                    ? t.budgets.over(money(cents - limit))
                                    : (nearLimit(cents, limit)
                                        ? s.near + " · "
                                        : "") +
                                      t.budgets.left(money(limit - cents))}
                                </span>
                                <span>
                                  {s.limit} {money(limit)}
                                </span>
                              </span>
                            </>
                          )}
                        </span>
                        <ChevronRight
                          aria-hidden
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      </Link>
                      {section.kind === "expense" && category && (
                        <button
                          type="button"
                          aria-label={s.limitOf(name)}
                          onClick={() => setEditing(category)}
                          className="min-h-11 min-w-11 shrink-0 rounded-xl px-2 text-sm font-bold text-primary hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          {s.limit}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ),
      )}
      {extra.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {t.home.otherCurrencies(extra.join(" · "))}
        </p>
      )}
      {past && sections[0].rows.some((r) => r.limit !== null) && (
        <p className="text-sm text-muted-foreground">{s.pastLimits}</p>
      )}
      <Link
        transitionTypes={GO}
        href={to("/categories")}
        className="flex min-h-11 items-center gap-2 self-start font-semibold text-primary"
      >
        <SlidersHorizontal aria-hidden size={18} />
        {s.setup}
      </Link>
      <Drawer
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <DrawerContent className="mx-auto max-w-md">
          <DrawerHeader>
            <DrawerTitle className="text-lg font-bold">
              {editing && s.limitOf(editing.name)}
            </DrawerTitle>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pt-4">
            {editing && (
              <LimitForm
                key={editing.id}
                category={editing}
                currency={currency}
                onDone={() => setEditing(null)}
              />
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function LimitForm({
  category,
  currency,
  onDone,
}: {
  category: Category;
  currency: CurrencyCode;
  onDone: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const s = spending[locale];
  const [value, setValue] = useState(
    category.budgetCents
      ? formatAmountInput(category.budgetCents, currency, locale)
      : "",
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const cents = value.trim() ? parseAmount(value) : null;
        if (value.trim() && !cents) return setError(t.categories.invalidBudget);
        setError(null);
        start(async () => {
          const result = await saveLimit(category.id, cents, currency).catch(
            () => ({ ok: false, error: "budget_save_failed" }) as const,
          );
          if (!result.ok) return setError(t.errors[result.error]);
          setSaved(true);
          await pause(SAVED_FEEDBACK_MS);
          toast.success(t.common.changesSaved);
          onDone();
        });
      }}
    >
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">
          {t.categories.budget(currency)}
        </span>
        <AmountInput
          value={value}
          onChange={setValue}
          currency={currency}
          placeholder={t.categories.noBudget}
          className="h-11"
        />
        <span className="text-sm text-muted-foreground">{s.limitHint}</span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <FormFooter
        submitLabel={t.common.saveChanges}
        pending={pending}
        saved={saved}
      />
    </form>
  );
}
