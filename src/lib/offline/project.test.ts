import "fake-indexeddb/auto";
import { beforeEach, expect, it, vi } from "vitest";
import {
  a,
  base1000,
  expense100,
  borrow500,
  pay200,
  confirmed,
} from "./fixtures.test-support";
import { dashboardData } from "@/components/cash-dashboard";
import { getSummary } from "../data";
import { fromISODate } from "../dates";
import { project } from "./project";
import { makeSnapshot, reconcile, type HomeRows } from "./snapshot";
import { db, enqueue, pending } from "./store";

vi.mock("@/components/cash-view", () => ({ CashView: vi.fn() }));
vi.mock("@/i18n/server", () => ({ getLocale: () => "es" }));
vi.mock("@/lib/data", () => ({
  getCurrentUser: () => ({ id: a.userId }),
  getSummary: vi.fn(),
  getPayPlan: () => ({ data: null }),
}));
vi.mock("@/lib/personal-data", () => ({ getPersonal: () => confirmed.loans }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({
    from: () => ({
      data: [],
      select() {
        return this;
      },
      match() {
        return this;
      },
      lte() {
        return this;
      },
      gte() {
        return this;
      },
      eq() {
        return this;
      },
      order() {
        return this;
      },
      maybeSingle() {
        return {
          data: {
            confirmed_on: confirmed.asOf,
            cash: 80000,
            daviplata: 5000,
            nequi: 10000,
            baseline: 25000,
          },
        };
      },
    }),
    rpc: (name: string) => ({
      data:
        name === "period_activity"
          ? {
              rows: [],
              savings: 0,
              reserve: 0,
              foreignCount: 0,
              earliest: null,
            }
          : [],
    }),
  }),
}));
beforeEach(async () => {
  await db.delete();
  await db.open();
});

it("Inicio coherente y conciliación", () => {
  expect(project(base1000, [expense100, borrow500, pay200])).toMatchObject({
    balanceCents: 120000,
    pendingCount: 3,
    spentCents: 10000,
    commitments: { paid: 20000, due: 30000 },
    dues: [{ cents: 30000 }],
  });
  expect(project(confirmed, [borrow500]).balanceCents).toBe(120000);
});

it("matches dashboardData with a secondary currency, an opening and separate pockets", async () => {
  const rows = {
    ...confirmed,
    anchor: confirmed.asOf,
    opening: 70000,
    pockets: [{ id: a.listId, name: "Reserva", balanceCents: 9000 }],
    history: [
      {
        currency: "USD",
        kind: "income",
        amountCents: 300000,
        categoryId: null,
        count: 1,
      },
      {
        currency: "COP",
        kind: "income",
        amountCents: 30000,
        categoryId: null,
        count: 1,
      },
      {
        currency: "COP",
        kind: "expense",
        amountCents: 10000,
        categoryId: null,
        count: 1,
      },
    ],
  } satisfies HomeRows;
  const base = makeSnapshot(a, confirmed.asOf, rows);
  vi.mocked(getSummary).mockResolvedValue(rows.history);
  const online = await dashboardData(
    { id: a.listId, currency: a.currency },
    fromISODate(confirmed.asOf),
  );
  expect(online).not.toBeNull();
  await enqueue(a, expense100);
  await reconcile(base);
  const queue = await pending(a);
  expect(queue).toEqual([]);
  const view = project(base, queue);
  const { incomeCents, spentCents, balanceCents, others } = view;
  expect({ incomeCents, spentCents, balanceCents, others }).toEqual(
    online?.totals,
  );
  expect(view.pockets).toEqual([
    { id: a.listId, name: "Reserva", balanceCents: 9000 },
  ]);
  expect(view).toMatchObject({
    balanceCents: 120000,
    incomeCents: 30000,
    spentCents: 10000,
    others: [{ currency: "USD", incomeCents: 300000 }],
  });
  const earlier = {
    ...expense100,
    id: a.userId,
    input: { ...expense100.input, date: "2026-12-31" },
  };
  expect(project(base, [earlier]).balanceCents).toBe(120000);
  expect(project(base1000, [earlier]).balanceCents).toBe(90000);
});

it("applies a payment only while its parent still has enough outstanding", () => {
  expect(project(base1000, [pay200, borrow500]).balanceCents).toBe(130000);
  const settled = {
    ...confirmed,
    loans: [
      {
        ...confirmed.loans[0],
        payments: [{ paid: confirmed.asOf, cents: 50000 }],
      },
    ],
    acknowledgedIds: [borrow500.id],
  };
  expect(project(settled, [pay200])).toMatchObject({
    pendingCount: 0,
    balanceCents: 120000,
    dues: [],
  });
});

it("reconciles receipts outside the recent 30, rejecting older responses and stale sessions", async () => {
  await enqueue(a, {
    ...expense100,
    input: { ...expense100.input, note: " Mercado " },
  });
  await reconcile(confirmed, async () => false);
  expect(await db.snapshots.count()).toBe(0);
  expect(await pending(a)).toHaveLength(1);
  await reconcile(confirmed);
  await reconcile(base1000);
  expect(await pending(a)).toEqual([]);
  expect((await db.snapshots.get([a.userId, a.listId]))?.value).toEqual(
    confirmed,
  );
});

it("preserves a different operation with the same UUID", async () => {
  const changed = {
    ...expense100,
    input: { ...expense100.input, amountCents: 4000 },
  };
  await enqueue(a, changed);
  await reconcile(confirmed);
  expect(await pending(a)).toEqual([changed]);
});

it("rolls back receipt deletions if the new snapshot cannot be saved", async () => {
  await enqueue(a, expense100);
  await expect(
    reconcile({ ...confirmed, extra: () => null } as typeof confirmed),
  ).rejects.toThrow();
  expect(await pending(a)).toEqual([expense100]);
});

it("requires a fresh receipt lookup after a concurrent enqueue", async () => {
  await enqueue(a, expense100);
  await expect(reconcile({ ...confirmed, checkedIds: [] })).rejects.toThrow(
    "outbox_changed",
  );
  expect(await pending(a)).toEqual([expense100]);
  expect(await db.snapshots.count()).toBe(0);
});

it("projects only matching categories after a refresh", () => {
  const category = {
    id: a.listId,
    name: "Market",
    kind: "expense" as const,
    emoji: "🛒",
    color: "#eeeeee",
    keywords: [],
    budgetCents: null,
  };
  const tx = {
    ...expense100,
    input: { ...expense100.input, categoryId: category.id },
  };
  expect(
    project({ ...base1000, categories: [category] }, [tx]).balanceCents,
  ).toBe(90000);
  expect(project(base1000, [tx])).toMatchObject({
    pendingCount: 0,
    balanceCents: 100000,
  });
  expect(
    project({ ...base1000, categories: [{ ...category, kind: "income" }] }, [
      tx,
    ]),
  ).toMatchObject({ pendingCount: 0, balanceCents: 100000 });
});

it("cierra el mes sin cerrar la quincena que cruza de mes", () => {
  const month = { from: "2027-01-01", income: 0, expenses: 500 };
  const pay = { from: "2027-01-25", income: 0, expenses: 100 };
  const period = { from: pay.from, to: "2027-02-10", end: "2027-02-09" };
  const day = "2027-02-01";
  const view = project(
    { ...base1000, month, pay, period },
    [{ ...expense100, day, input: { ...expense100.input, date: day } }],
    day,
  );
  expect(view.month).toEqual(month);
  expect(view.pay?.expenses).toBe(10100);
  expect(view).toMatchObject({
    staleMonth: true,
    stalePeriod: false,
    balanceCents: 90000,
  });
});

it("no atribuye a una quincena vencida los movimientos del día de pago", () => {
  const pay = { from: base1000.period!.from, income: 0, expenses: 100 };
  const day = base1000.period!.to;
  const view = project(
    { ...base1000, month: pay, pay },
    [{ ...expense100, day, input: { ...expense100.input, date: day } }],
    day,
  );
  expect(view.pay).toEqual(pay);
  expect(view.month?.expenses).toBe(10100);
  expect(view).toMatchObject({
    staleMonth: false,
    stalePeriod: true,
    balanceCents: 90000,
  });
});
