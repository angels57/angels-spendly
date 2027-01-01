import { describe, it, expect } from "vitest";
import { cashFlow, commitments, parsePersonal, outstanding } from "./personal";
import { buildNotification } from "./push/messages";
const today = "2026-12-30";
const loan = {
  id: "a",
  person: "Juan",
  borrowed: true,
  opened: today,
  due: "2027-01-01",
  principal: 50000,
  payments: [],
};
const parse = (s: string) => parsePersonal(s, today, [loan], "2027-01-01");
describe("personal loans", () => {
  it.each([
    ["Juan me prestó 500 hasta el viernes", "Juan", true, "2027-01-01"],
    ["Préstamo Juan 500", "Juan", true, undefined],
    ["Le presté 500 a María hasta el 15", "María", false, "2027-01-15"],
    ["Me prestaron 500 para la quincena", "—", true, "2027-01-01"],
    [
      "Juan me prestó 500 hasta la próxima quincena",
      "Juan",
      true,
      "2027-01-01",
    ],
    ["Juan me prestó 500 hasta mañana", "Juan", true, "2026-12-31"],
  ] as const)("understands %s", (text, person, borrowed, due) => {
    expect(parse(text)?.entry).toMatchObject({
      person,
      borrowed,
      cents: 50000,
      due,
    });
  });
  it("applies payments only to a single matching balance", () => {
    expect(parse("Le devolví 200 a Juan")?.entry).toMatchObject({
      loan: "a",
      cents: 20000,
    });
    expect(parse("Saldé lo de Juan")?.entry.cents).toBe(50000);
    expect(parse("Le aboné 501 a Juan")?.invalidPayment).toBe(true);
    expect(
      parsePersonal("Juan me devolvió 200", today, [
        { ...loan, borrowed: false },
      ])?.entry.loan,
    ).toBe("a");
    expect(
      parsePersonal("Le devolví 200 a Juan", today, [loan, loan])
        ?.invalidPayment,
    ).toBe(true);
    expect(parse("comida 500")).toBeNull();
  });
  it("reads «me pagó» as a repayment only for a matching open loan", () => {
    const lent = { ...loan, id: "b", person: "Ana", borrowed: false };
    const at = (s: string) => parsePersonal(s, today, [loan, lent]);
    // More than Ana owes is still about the loan: it asks to check the balance.
    expect(at("Ana me pagó 20 mil")?.invalidPayment).toBe(true);
    expect(at("Ana me pagó 200")?.entry).toMatchObject({
      loan: "b",
      borrowed: false,
      cents: 20000,
    });
    expect(at("me pagó Ana 200")?.entry.loan).toBe("b");
    expect(at("le pagué 200 a Juan")?.entry).toMatchObject({
      loan: "a",
      borrowed: true,
    });
    for (const text of [
      "me pagaron 1600000",
      "Pedro me pagó 200",
      "le pagué 200 al plomero",
    ])
      expect(at(text)).toBeNull();
  });
  it("reserves once across payday and payments", () => {
    const period = { from: "2027-01-01", to: "2027-01-15" };
    const partial = {
      ...loan,
      payments: [{ paid: period.from, cents: 20000 }],
    };
    expect(commitments([loan], { from: today, to: period.from }).total).toBe(0);
    expect(commitments([partial], period)).toEqual({
      due: 30000,
      paid: 20000,
      total: 50000,
    });
    expect(cashFlow([partial], today)).toBe(50000);
    expect(cashFlow([partial], period.from)).toBe(30000);
    expect(cashFlow([partial], period.from, period.from)).toBe(-20000);
    expect(cashFlow([{ ...partial, borrowed: false }], period.from)).toBe(
      -30000,
    );
    expect(
      outstanding({
        ...partial,
        payments: [...partial.payments, { paid: period.from, cents: 30000 }],
      }),
    ).toBe(0);
  });
  it("hides amounts on lock screen", () => {
    expect(
      buildNotification({
        key: "x",
        locale: "es",
        kind: "personal",
        hide_amounts: true,
        data: {
          borrowed: true,
          tomorrow: true,
          amountCents: 50000,
          currency: "USD",
        },
      })?.body,
    ).toBe("Mañana · por devolver");
  });
});
