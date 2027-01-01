import "fake-indexeddb/auto";
import { shift } from "../period-report";
import { beforeEach, expect, test } from "vitest";
import {
  a,
  expense100,
  base1000,
  borrow500,
  pay200,
} from "./fixtures.test-support";
import { db, pending, pendingRows } from "./store";
import { project } from "./project";
import { submit, activeOperations, pendingTransactions } from "./submit";

import { afterEach, vi } from "vitest";
import { saveDraft, discardRejected, type Session } from "./submit";
import { parseExpense, toISODate } from "../parser";
import { parsePersonal, outstanding } from "../personal";
import { drain } from "./sync";

beforeEach(async () => {
  await db.outbox.clear();
});
test("Registro y saldo inmediato", async () => {
  expect(await submit(a, expense100)).toBe("queued");
  expect(project(base1000, await pending(a)).balanceCents).toBe(90000);
});
test("Revisión de préstamo excluye su abono", async () => {
  await submit(a, borrow500);
  await submit(a, pay200);
  await db.outbox.update([a.userId, a.listId, borrow500.id], {
    state: "review",
  });
  expect(activeOperations(await pendingRows(a))).toEqual([]);
});

vi.mock("./sync", () => ({ drain: vi.fn(async () => {}) }));
const session: Session = {
  scope: a,
  generation: "1",
  hooks: { guard: async () => true, onAuth: async () => {}, onSynced() {} },
};
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

test("Sin red, entrada rápida y manual actualizan mes y quincena", async () => {
  const now = new Date();
  const day = toISODate(now);
  const expense = parseExpense("mercado 100", [], now);
  const input = {
    ...expense100.input,
    amountCents: expense.amountCents!,
    date: expense.date,
    note: expense.note,
  };
  expect(
    await saveDraft(session, {
      type: "tx",
      id: expense100.id,
      input,
      source: "text",
    }),
  ).toBe(true);
  expect(
    await saveDraft(session, {
      type: "tx",
      id: borrow500.id,
      input: { ...input, kind: "income" },
      source: "manual",
    }),
  ).toBe(true);
  const month = { from: day, income: 0, expenses: 0 };
  const view = project(
    {
      ...base1000,
      month,
      pay: month,
      period: { from: day, to: shift(day, 15), end: shift(day, 14) },
    },
    await pending(a),
    day,
  );
  expect(view.month).toEqual({ from: day, income: 10000, expenses: 10000 });
  expect(view.pay).toEqual(view.month);
  expect(view.balanceCents).toBe(base1000.balanceCents);
  expect(month.expenses).toBe(0);
  expect(drain).toHaveBeenCalledTimes(2);
});

test.each([
  ["Ana me prestó 500", "le aboné 200 a Ana", true],
  ["le presté 500 a Ana", "Ana me devolvió 200", false],
] as const)(
  "Sin red, abono, cobro y liquidación de %s",
  async (open, payment, borrowed) => {
    const day = toISODate(new Date());
    const view = async () =>
      project(base1000, activeOperations(await pendingRows(a)), day);
    const loan = parsePersonal(open, day, [])!.entry;
    expect(
      await saveDraft(session, { type: "loan", id: borrow500.id, input: loan }),
    ).toBe(true);
    const part = parsePersonal(payment, day, (await view()).loans)!.entry;
    expect(part.loan).toBe(borrow500.id);
    expect(
      await saveDraft(session, { type: "loan", id: pay200.id, input: part }),
    ).toBe(true);
    expect(
      (await pending(a)).find((op) => op.id === pay200.id)?.dependsOn,
    ).toBe(borrow500.id);
    const partial = await view();
    expect(outstanding(partial.loans[0])).toBe(30000);
    expect(partial.balanceCents).toBe(borrowed ? 130000 : 70000);
    expect(
      await saveDraft(session, {
        type: "loan",
        id: expense100.id,
        input: { ...part, cents: 30000 },
      }),
    ).toBe(true);
    expect((await view()).balanceCents).toBe(100000);
    await discardRejected(session, expense100.id);
    expect(await pending(a)).toHaveLength(3);
    await db.outbox.update([a.userId, a.listId, expense100.id], {
      state: "review",
    });
    expect((await view()).balanceCents).toBe(partial.balanceCents);
    await discardRejected(session, expense100.id);
    expect(await pending(a)).toHaveLength(2);
  },
);

test("Escritura fallida conserva el borrador y no inicia envío", async () => {
  const draft = {
    type: "tx",
    source: "text",
    input: { ...expense100.input },
    id: expense100.id,
  } as const;
  vi.spyOn(db.outbox, "add").mockRejectedValueOnce(
    new DOMException("full", "QuotaExceededError"),
  );
  expect(await saveDraft(session, draft)).toBe(false);
  expect(draft.input.note).toBe("Mercado");
  expect(await pending(a)).toEqual([]);
  expect(drain).not.toHaveBeenCalled();
});

test("Movimientos filtra pendientes y no duplica altas confirmadas", async () => {
  await submit(a, expense100);
  const rows = await pendingRows(a);
  expect(
    pendingTransactions(rows, base1000, {
      from: "2027-01-01",
      to: "2027-02-01",
      q: "MERCADO",
      categoryId: "none",
    }),
  ).toMatchObject([
    { id: expense100.id, pending: true, occurredOn: expense100.day },
  ]);
  for (const filter of [
    { to: expense100.day },
    { from: "2027-02-01" },
    { categoryId: a.listId },
    { q: "otro" },
  ])
    expect(pendingTransactions(rows, base1000, filter)).toEqual([]);
  expect(
    pendingTransactions(rows, {
      ...base1000,
      acknowledgedIds: [expense100.id],
    }),
  ).toEqual([]);
  expect(
    pendingTransactions([{ ...rows[0], state: "review" }], base1000),
  ).toEqual([]);
});
