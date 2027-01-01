import type { Category, SummaryRow } from "./data";
import { totalsByCurrency, type CurrencyCode } from "./money";

export function homeSummary(rows: SummaryRow[], currency: CurrencyCode) {
  const [{ spentCents, incomeCents }, ...others] = totalsByCurrency(
    rows,
    currency,
  );
  return {
    spentCents,
    incomeCents,
    balanceCents: incomeCents - spentCents,
    others,
  };
}

export type SpentCategory = {
  id: string;
  name: string;
  emoji: string;
  cents: number;
  /** What exceeds its monthly limit, or 0. */
  over: number;
};

/** Spending per category, largest first. "none" gathers what has no category. */
export function spentCategories(
  rows: { categoryId: string | null; cents: number }[],
  categories: Pick<Category, "id" | "name" | "emoji" | "budgetCents">[],
  uncategorized: string,
): SpentCategory[] {
  const totals = new Map<string, number>();
  for (const { categoryId, cents } of rows) {
    const id = categoryId ?? "none";
    totals.set(id, (totals.get(id) ?? 0) + cents);
  }
  return [...totals]
    .filter(([, cents]) => cents > 0)
    .map(([id, cents]) => {
      const category = categories.find((c) => c.id === id);
      return {
        id,
        name: category?.name ?? uncategorized,
        emoji: category?.emoji ?? "💸",
        cents,
        over: category?.budgetCents
          ? Math.max(0, cents - category.budgetCents)
          : 0,
      };
    })
    .sort((a, b) => b.cents - a.cents);
}
