import { describe, expect, it } from "vitest";
import {
  formatAmountInput,
  formatAmountTyping,
  formatMoney,
  fromCents,
  percentChange,
  toCents,
  totalsByCurrency,
} from "./money";

describe("money", () => {
  it("convierte a centavos sin errores de coma flotante", () => {
    expect(toCents(0.1) + toCents(0.2)).toBe(30);
    expect(toCents("45.50")).toBe(4550);
    expect(toCents(19.99)).toBe(1999);
  });

  it("vuelve de centavos a unidades", () => {
    expect(fromCents(4550)).toBe(45.5);
  });

  it("rechaza montos que no son números", () => {
    expect(() => toCents("abc")).toThrow();
  });

  it("en español, a la colombiana: $ solo es el peso colombiano", () => {
    // Intl separa el símbolo con un espacio no separable (U+00A0).
    expect(formatMoney(1_200_000_00, "COP", "es")).toBe("$\u00a01.200.000");
    expect(formatMoney(1250, "USD", "es")).toBe("US$\u00a012,50");
    expect(formatMoney(72927, "EUR", "es")).toBe("729,27\u00a0€");
    expect(formatMoney(1250, "MXN", "es")).toBe("MXN\u00a012,50");
  });

  it("en inglés, como en EE. UU.: símbolo solo si no es ambiguo", () => {
    expect(formatMoney(1_200_000_00, "COP", "en")).toBe("COP\u00a01,200,000");
    expect(formatMoney(1250, "USD", "en")).toBe("$12.50");
    expect(formatMoney(72927, "EUR", "en")).toBe("€729.27");
    expect(formatMoney(1250, "MXN", "en")).toBe("MX$12.50");
  });

  it("prepara el monto para un campo de texto", () => {
    expect(formatAmountInput(1_200_000, "COP", "es")).toBe("12.000");
    expect(formatAmountInput(150_000_000, "COP", "es")).toBe("1.500.000");
    expect(formatAmountInput(1250, "USD", "es")).toBe("12,50");
    expect(formatAmountInput(123_450, "USD", "es")).toBe("1.234,50");
    expect(formatAmountInput(1250, "COP", "es")).toBe("12,50");
    expect(formatAmountInput(150_000_000, "COP", "en")).toBe("1,500,000");
    expect(formatAmountInput(123_450, "USD", "en")).toBe("1,234.50");
  });

  it.each([
    ["45000", "COP", "45.000"],
    ["1.5000", "COP", "15.000"],
    ["45.000,5", "COP", "45.000"],
    ["007", "COP", "7"],
    ["", "COP", ""],
    ["1234", "USD", "1.234"],
    ["1.234,5", "USD", "1.234,5"],
    ["12.", "USD", "12,"],
    ["12,999", "USD", "12,99"],
    [",5", "USD", "0,5"],
    ["1.2345", "USD", "12.345"],
    ["$ 12a", "USD", "12"],
  ])("es: al escribir %s en %s → %s", (raw, currency, text) => {
    expect(formatAmountTyping(raw, currency, "es")).toBe(text);
  });

  it.each([
    ["45000", "COP", "45,000"],
    ["1,5000", "COP", "15,000"],
    ["45,000.5", "COP", "45,000"],
    ["1234", "USD", "1,234"],
    ["1,234.5", "USD", "1,234.5"],
    ["12,", "USD", "12."],
    ["12.999", "USD", "12.99"],
    [".5", "USD", "0.5"],
    ["1,2345", "USD", "12,345"],
  ])("en: al escribir %s en %s → %s", (raw, currency, text) => {
    expect(formatAmountTyping(raw, currency, "en")).toBe(text);
  });
});

describe("totalsByCurrency", () => {
  it("conserva el ingreso sin categoría", () => {
    expect(
      totalsByCurrency(
        [
          {
            kind: "income",
            category: null,
            amountCents: 2500,
            currency: "COP",
          },
        ],
        "COP",
      )[0],
    ).toMatchObject({ incomeCents: 2500, spentCents: 0 });
  });

  const expense = { kind: "expense" as const };
  const income = { kind: "income" as const };

  it("separa por moneda, con la principal primero aunque esté vacía", () => {
    expect(
      totalsByCurrency(
        [
          { amountCents: 500, currency: "EUR", ...expense, category: expense },
          { amountCents: 2000, currency: "USD", ...expense, category: null },
          { amountCents: 100, currency: "USD", ...income, category: income },
        ],
        "COP",
      ),
    ).toEqual([
      { currency: "COP", spentCents: 0, incomeCents: 0 },
      { currency: "USD", spentCents: 2000, incomeCents: 100 },
      { currency: "EUR", spentCents: 500, incomeCents: 0 },
    ]);
  });
});

describe("percentChange", () => {
  it("redondea el cambio y no divide por cero", () => {
    expect(percentChange(92, 100)).toBe(-8);
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(100, 100)).toBe(0);
    expect(percentChange(100, 0)).toBeNull();
  });
});
