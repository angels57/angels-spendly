// Cálculos de presupuestos: funciones puras para usarlas en servidor y
// cliente y para poder testearlas.

type CategoryLike = {
  id: string;
  kind: "expense" | "income";
  budgetCents: number | null;
};

type TransactionLike = {
  categoryId: string | null;
  amountCents: number;
};

/** Gastado por categoría (en centavos) de una lista de movimientos. */
export function spentByCategory(
  transactions: TransactionLike[],
): Record<string, number> {
  const spent: Record<string, number> = {};
  for (const t of transactions) {
    if (!t.categoryId) continue;
    spent[t.categoryId] = (spent[t.categoryId] ?? 0) + t.amountCents;
  }
  return spent;
}

/** Categorías con importe o con límite, de más a menos; `category` es null
 * para lo que aún no tiene categoría. */
export function categorySpending<T extends CategoryLike>(
  categories: T[],
  rows: TransactionLike[],
  kind: CategoryLike["kind"],
): { category: T | null; cents: number; limit: number | null }[] {
  const spent = spentByCategory(rows);
  const loose = rows
    .filter((r) => !r.categoryId)
    .reduce((sum, r) => sum + r.amountCents, 0);
  return [
    ...categories
      .filter((c) => c.kind === kind || spent[c.id])
      .map((category) => ({
        category,
        cents: spent[category.id] ?? 0,
        limit: kind === "expense" ? category.budgetCents : null,
      })),
    { category: null, cents: loose, limit: null },
  ]
    .filter((r) => r.cents > 0 || r.limit)
    .sort((a, b) => b.cents - a.cents);
}
