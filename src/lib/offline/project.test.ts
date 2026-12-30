import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import {
  a,
  base1000,
  expense100,
  borrow500,
  pay200,
  confirmed,
} from "./fixtures.test-support";
import { project } from "./project";
import { makeSnapshot, reconcile } from "./snapshot";
import { db, enqueue, pending } from "./store";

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

it("matches dashboardData with a secondary currency, an opening and separate pockets", () => {
  const base = makeSnapshot(a, confirmed.asOf, {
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
  });
  expect(project(base, [])).toMatchObject({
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
