import { expect, it } from "vitest";
import { homeSummary, spentCategories } from "./home-summary";

const expense = {
  categoryId: null,
  amountCents: 128450000,
  kind: "expense",
  currency: "COP",
  count: 1,
} as const;

it("keeps income and foreign spending separate from COP expenses", () => {
  expect(
    homeSummary(
      [
        expense,
        { ...expense, kind: "income", amountCents: 320000000 },
        { ...expense, currency: "USD", amountCents: 1000 },
      ],
      "COP",
    ),
  ).toEqual({
    spentCents: 128450000,
    incomeCents: 320000000,
    balanceCents: 191550000,
    others: [{ currency: "USD", spentCents: 1000, incomeCents: 0 }],
  });
});

it("shows zero for an empty month and preserves negative balances", () => {
  expect(homeSummary([], "COP")).toEqual({
    spentCents: 0,
    incomeCents: 0,
    balanceCents: 0,
    others: [],
  });
  expect(homeSummary([expense], "COP").balanceCents).toBe(-expense.amountCents);
});

it("ranks the month's categories, adding split rows and naming the rest", () => {
  const food = {
    id: "food",
    name: "Comida",
    emoji: "🥑",
    budgetCents: 250,
  };
  expect(
    spentCategories(
      [
        { categoryId: "food", cents: 100 },
        { categoryId: null, cents: 250 },
        { categoryId: "food", cents: 200 },
        { categoryId: "gone", cents: 0 },
      ],
      [food],
      "Sin categoría",
    ),
  ).toEqual([
    { id: "food", name: "Comida", emoji: "🥑", cents: 300, over: 50 },
    { id: "none", name: "Sin categoría", emoji: "💸", cents: 250, over: 0 },
  ]);
});
