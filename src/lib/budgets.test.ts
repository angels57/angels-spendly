import { describe, expect, it } from "vitest";
import { categorySpending, spentByCategory } from "./budgets";

const categories = [
  { id: "comida", kind: "expense" as const, budgetCents: 20000 },
  { id: "ocio", kind: "expense" as const, budgetCents: 5000 },
  { id: "casa", kind: "expense" as const, budgetCents: null },
  { id: "sueldo", kind: "income" as const, budgetCents: 100000 },
];

const transactions = [
  { categoryId: "comida", amountCents: 1850 },
  { categoryId: "comida", amountCents: 4000 },
  { categoryId: "ocio", amountCents: 6000 },
  { categoryId: "casa", amountCents: 80000 },
  { categoryId: null, amountCents: 999 },
];

describe("budgets", () => {
  it("suma lo gastado por categoría e ignora lo que no tiene categoría", () => {
    expect(spentByCategory(transactions)).toEqual({
      comida: 5850,
      ocio: 6000,
      casa: 80000,
    });
  });

  it("lista lo gastado o limitado, de más a menos, con lo que falta clasificar", () => {
    expect(
      categorySpending(categories, transactions, "expense").map((r) => [
        r.category?.id ?? "none",
        r.cents,
        r.limit,
      ]),
    ).toEqual([
      ["casa", 80000, null],
      ["ocio", 6000, 5000],
      ["comida", 5850, 20000],
      ["none", 999, null],
    ]);
  });

  it("muestra un límite aunque no haya gastos, y omite lo vacío", () => {
    expect(
      categorySpending(categories, [], "expense").map((r) => r.category?.id),
    ).toEqual(["comida", "ocio"]);
  });

  it("un ingreso nunca lleva límite", () => {
    expect(
      categorySpending(
        categories,
        [{ categoryId: "sueldo", amountCents: 7 }],
        "income",
      ),
    ).toEqual([{ category: categories[3], cents: 7, limit: null }]);
  });
});
