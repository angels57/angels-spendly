import { expect, it } from "vitest";
import { payPeriod } from "./pay-plan";
import { shift } from "./period-report";
import { runway, closingMargin } from "./outlook";
import { homeSummary } from "./home-summary";
import { amortize, type Payment } from "./credits";

it.each([
  [15, 31],
  [1, 15],
  [14, 30],
])(
  "keeps consecutive periods for paydays %i and %i",
  (first_day, second_day) => {
    const days = { first_day, second_day };
    for (let year = 2026; year <= 2032; year++) {
      for (let m = 0; m < 12; m++) {
        for (const day of [first_day, second_day]) {
          const date = new Date(
            year,
            m,
            Math.min(day, new Date(year, m + 1, 0).getDate()),
          );
          const current = payPeriod(date, days);
          const before = new Date(date);
          before.setDate(before.getDate() - 1);
          const previous = payPeriod(before, days);
          expect(previous.to).toBe(current.from);
          expect(shift(previous.end, 1)).toBe(current.from);
          expect(current.to > current.from).toBe(true);
        }
      }
    }
  },
);
it("matches the last projected day to the summary including overdue bills, savings and a purchase", () => {
  const start = "2028-02-28";
  for (let days = 1; days <= 31; days++) {
    const payday = shift(start, days),
      trend = days === 1 ? 0 : 123457;
    const dues = [
      { label: "late", day: "2028-02-26", cents: 10000 },
      { label: "last", day: shift(payday, -1), cents: 503 },
      { label: "next", day: payday, cents: 15000 },
    ];
    const p = {
      days,
      payday,
      trend,
      close: 150000 - 10503 - trend,
      margin: 0,
      due: 10503,
      limited: false,
    };
    for (const purchase of [0, 1, 150000]) {
      const result = runway(start, 150000, 25000, dues, p, purchase);
      expect(result.last.protectedBalance).toBe(
        closingMargin(p.close, 25000, purchase),
      );
      expect(result.days.flatMap((d) => d.bills)).toEqual(dues.slice(0, 2));
      expect(result.payday).toEqual([dues[2]]);
    }
  }
});
it("separates paid cash from confirmed principal, including an unconfirmed installment", () => {
  const installment: Payment = {
    tx: "1",
    credit: "a",
    automatic: true,
    capital: null,
    paid: 280000,
    note: "",
    day: "2026-12-15",
  };
  const loan = amortize(3900000, [
    installment,
    { ...installment, tx: "2", capital: 235000, day: "2027-01-15" },
  ]);
  const base = { categoryId: null, currency: "COP", count: 1 } as const;
  const ledger = homeSummary(
    [
      { ...base, kind: "income", amountCents: 159654700 },
      { ...base, kind: "expense", amountCents: 56000000 },
      { ...base, kind: "expense", currency: "USD", amountCents: 999 },
    ],
    "COP",
  );
  expect(ledger.balanceCents).toBe(103654700);
  expect(loan).toMatchObject({
    remaining: 366500000,
    pending: 1,
    charges: 4500000,
  });
});
